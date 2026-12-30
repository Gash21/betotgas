use std::{
    env,
    net::SocketAddr,
    path::{Path, PathBuf},
};

use betotgas_server::{ProgressApi, SharedRooms, StoreResult, app, restore, send_snapshots};
use tokio::{
    net::TcpListener,
    signal::unix::{SignalKind, signal},
};

#[tokio::main]
async fn main() -> StoreResult<()> {
    let data_dir = env::var_os("BETOTGAS_DATA_DIR").map(PathBuf::from);
    let arguments: Vec<_> = env::args().skip(1).collect();
    match arguments.iter().map(String::as_str).collect::<Vec<_>>()[..] {
        [] => serve(data_dir.as_deref()).await,
        ["restore", backup] => {
            let data_dir = data_dir.ok_or("set BETOTGAS_DATA_DIR to the folder to restore")?;
            restore(&data_dir, Path::new(backup))?;
            println!("restored {backup}");
            Ok(())
        }
        _ => Err("usage: betotgas-server [restore <backup file>]".into()),
    }
}

async fn serve(data_dir: Option<&Path>) -> StoreResult<()> {
    let address = env::var("BETOTGAS_ADDRESS").unwrap_or_else(|_| "127.0.0.1:8080".into());
    let client_dir =
        PathBuf::from(env::var("BETOTGAS_CLIENT_DIR").unwrap_or_else(|_| "../client/dist".into()));
    let progress = match data_dir {
        Some(folder) => {
            let client_ip_header = env::var("BETOTGAS_CLIENT_IP_HEADER").ok();
            ProgressApi::open(
                folder,
                client_ip_header.map(|name| name.parse()).transpose()?,
            )?
        }
        None => {
            println!("BETOTGAS_DATA_DIR is not set, so progress is not stored");
            ProgressApi::default()
        }
    };
    let rooms = SharedRooms::default();
    let service = app(&client_dir, rooms.clone(), progress.clone())
        .into_make_service_with_connect_info::<SocketAddr>();
    let listener = TcpListener::bind(&address).await?;
    println!("listening on {address}");

    let mut terminate = signal(SignalKind::terminate())?;
    // Open sockets never finish on their own, so a graceful drain would hang until the kill.
    tokio::select! {
        result = axum::serve(listener, service) => result?,
        () = send_snapshots(rooms) => (),
        () = progress.keep_backups() => (),
        _ = terminate.recv() => (),
        _ = tokio::signal::ctrl_c() => (),
    }
    Ok(())
}
