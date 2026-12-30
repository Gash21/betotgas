use std::{env, io, path::PathBuf};

use betotgas_server::{SharedRooms, app, send_snapshots};
use tokio::{
    net::TcpListener,
    signal::unix::{SignalKind, signal},
};

#[tokio::main]
async fn main() -> io::Result<()> {
    let address = env::var("BETOTGAS_ADDRESS").unwrap_or_else(|_| "127.0.0.1:8080".into());
    let client_dir =
        PathBuf::from(env::var("BETOTGAS_CLIENT_DIR").unwrap_or_else(|_| "../client/dist".into()));
    let rooms = SharedRooms::default();
    let listener = TcpListener::bind(&address).await?;
    println!("listening on {address}");

    let mut terminate = signal(SignalKind::terminate())?;
    // Open sockets never finish on their own, so a graceful drain would hang until the kill.
    tokio::select! {
        result = axum::serve(listener, app(&client_dir, rooms.clone())) => result,
        () = send_snapshots(rooms) => Ok(()),
        _ = terminate.recv() => Ok(()),
        _ = tokio::signal::ctrl_c() => Ok(()),
    }
}
