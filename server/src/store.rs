use std::{
    error::Error,
    fs::{self, File},
    path::{Path, PathBuf},
    time::Duration,
};

use rusqlite::{Connection, OpenFlags, OptionalExtension, TransactionBehavior, params};
use sha2::{Digest, Sha256};

use crate::protocol::ROOM_CODE_ALPHABET;

const DATABASE: &str = "progress.db";
const LOCK: &str = "progress.lock";
const BACKUP_FOLDER: &str = "backups";
const BACKUPS_KEPT: usize = 7;
const TRANSFER_CODE_LENGTH: usize = 8;
pub const TRANSFER_SECONDS: i64 = 600;

/// Each entry runs once, in order. Add to the end and never change one that has been released.
const MIGRATIONS: [&str; 1] = ["
    CREATE TABLE riders (
        id INTEGER PRIMARY KEY,
        key_hash BLOB NOT NULL UNIQUE,
        progress TEXT NOT NULL,
        revision INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE transfer_codes (
        code_hash BLOB PRIMARY KEY,
        rider_id INTEGER NOT NULL UNIQUE REFERENCES riders (id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL,
        claimed_by BLOB
    ) STRICT;
"];

/// The key itself stays on the phone.
pub type KeyHash = [u8; 32];
pub type StoreResult<T> = Result<T, Box<dyn Error + Send + Sync>>;

pub fn hash(secret: &[u8]) -> KeyHash {
    Sha256::digest(secret).into()
}

#[derive(Debug, PartialEq)]
pub struct Progress {
    pub revision: i64,
    /// A JSON object.
    pub json: String,
}

#[derive(Debug, PartialEq)]
pub enum SaveOutcome {
    Saved { revision: i64 },
    Conflict(Progress),
    UnknownRider,
}

pub struct Store {
    connection: Connection,
    folder: PathBuf,
    /// Held until the store closes, so a restore cannot replace a database in use.
    _lock: File,
}

impl Store {
    pub fn open(folder: &Path) -> StoreResult<Self> {
        fs::create_dir_all(folder)?;
        let lock = File::create(folder.join(LOCK))?;
        lock.lock_shared()?;
        let mut connection = Connection::open(folder.join(DATABASE))?;
        connection.busy_timeout(Duration::from_secs(5))?;
        connection.pragma_update(None, "journal_mode", "wal")?;
        connection.pragma_update(None, "synchronous", "full")?;
        connection.pragma_update(None, "foreign_keys", true)?;
        migrate(&mut connection)?;
        Ok(Self {
            connection,
            folder: folder.into(),
            _lock: lock,
        })
    }

    pub fn load(&self, key: &KeyHash) -> StoreResult<Option<Progress>> {
        Ok(progress_of(&self.connection, key)?)
    }

    /// Revision 0 starts a new rider. Any other must be the one last read.
    pub fn save(
        &mut self,
        key: &KeyHash,
        revision: i64,
        json: &str,
        now: i64,
    ) -> StoreResult<SaveOutcome> {
        let transaction = self
            .connection
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let outcome = match progress_of(&transaction, key)? {
            None if revision != 0 => SaveOutcome::UnknownRider,
            None => {
                transaction.execute(
                    "INSERT INTO riders (key_hash, progress, revision, updated_at) VALUES (?1, ?2, 1, ?3)",
                    params![key, json, now],
                )?;
                SaveOutcome::Saved { revision: 1 }
            }
            Some(current) if current.revision != revision => SaveOutcome::Conflict(current),
            Some(_) => {
                transaction.execute(
                    "UPDATE riders SET progress = ?2, revision = revision + 1, updated_at = ?3 WHERE key_hash = ?1",
                    params![key, json, now],
                )?;
                SaveOutcome::Saved {
                    revision: revision + 1,
                }
            }
        };
        transaction.commit()?;
        Ok(outcome)
    }

    /// Replaces any code the rider made before.
    pub fn create_transfer(&self, key: &KeyHash, now: i64) -> StoreResult<Option<String>> {
        let code = random_code()?;
        let created = self.connection.execute(
            "INSERT OR REPLACE INTO transfer_codes (code_hash, rider_id, expires_at)
             SELECT ?1, id, ?2 FROM riders WHERE key_hash = ?3",
            params![hash(code.as_bytes()), now + TRANSFER_SECONDS, key],
        )?;
        Ok((created == 1).then_some(code))
    }

    /// Hands the rider to `new_key`. The same phone may repeat it, in case the first answer got lost.
    pub fn claim_transfer(
        &mut self,
        code: &str,
        new_key: &KeyHash,
        now: i64,
    ) -> StoreResult<Option<Progress>> {
        let transaction = self
            .connection
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let code_hash = hash(code.as_bytes());
        let rider: Option<i64> = transaction
            .query_row(
                "SELECT rider_id FROM transfer_codes
                 WHERE code_hash = ?1 AND expires_at > ?2 AND (claimed_by IS NULL OR claimed_by = ?3)",
                params![code_hash, now, new_key],
                |row| row.get(0),
            )
            .optional()?;
        let Some(rider) = rider else {
            return Ok(None);
        };
        transaction.execute(
            "DELETE FROM riders WHERE key_hash = ?1 AND id <> ?2",
            params![new_key, rider],
        )?;
        transaction.execute(
            "UPDATE riders SET key_hash = ?1 WHERE id = ?2",
            params![new_key, rider],
        )?;
        transaction.execute(
            "UPDATE transfer_codes SET claimed_by = ?1 WHERE code_hash = ?2",
            params![new_key, code_hash],
        )?;
        let progress = progress_of(&transaction, new_key)?;
        transaction.commit()?;
        Ok(progress)
    }

    /// Makes today's backup if it is missing, and drops old backups and codes.
    pub fn maintain(&self, now: i64) -> StoreResult<()> {
        self.connection
            .execute("DELETE FROM transfer_codes WHERE expires_at <= ?1", [now])?;
        let day: String = self.connection.query_row(
            "SELECT strftime('%Y-%m-%d', ?1, 'unixepoch')",
            [now],
            |row| row.get(0),
        )?;
        let folder = self.folder.join(BACKUP_FOLDER);
        fs::create_dir_all(&folder)?;
        let backup = folder.join(format!("progress-{day}.db"));
        if !backup.exists() {
            let unfinished = folder.join("unfinished");
            remove_if_present(&unfinished)?;
            let target = unfinished.to_str().ok_or("the data folder is not UTF-8")?;
            self.connection.execute("VACUUM INTO ?1", [target])?;
            File::open(&unfinished)?.sync_all()?;
            fs::rename(&unfinished, &backup)?;
        }
        let mut backups: Vec<PathBuf> = fs::read_dir(&folder)?
            .map(|entry| entry.map(|entry| entry.path()))
            .collect::<Result<_, _>>()?;
        backups.retain(|path| {
            path.file_name()
                .and_then(|name| name.to_str())
                .is_some_and(|name| name.starts_with("progress-") && name.ends_with(".db"))
        });
        backups.sort();
        for old in backups.iter().rev().skip(BACKUPS_KEPT) {
            fs::remove_file(old)?;
        }
        Ok(())
    }
}

/// Puts a backup in place. The database it replaces is kept next to it.
pub fn restore(folder: &Path, backup: &Path) -> StoreResult<()> {
    let lock = File::create(folder.join(LOCK))?;
    lock.try_lock()
        .map_err(|_| "stop the server before restoring")?;

    let unfinished = folder.join("restoring.db");
    fs::copy(backup, &unfinished)?;
    let checked = check(&unfinished);
    if checked.is_err() {
        fs::remove_file(&unfinished)?;
        return checked;
    }
    File::open(&unfinished)?.sync_all()?;
    for suffix in ["", "-wal", "-shm"] {
        let replaced = folder.join(format!("before-restore.db{suffix}"));
        remove_if_present(&replaced)?;
        let current = folder.join(format!("{DATABASE}{suffix}"));
        if current.exists() {
            fs::rename(current, replaced)?;
        }
    }
    fs::rename(unfinished, folder.join(DATABASE))?;
    Ok(())
}

fn check(database: &Path) -> StoreResult<()> {
    let connection = Connection::open_with_flags(database, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    let health: String = connection.query_row("PRAGMA integrity_check", [], |row| row.get(0))?;
    if health != "ok" {
        return Err(format!("the backup is damaged: {health}").into());
    }
    connection.query_row("SELECT count(*) FROM riders", [], |_| Ok(()))?;
    Ok(())
}

fn migrate(connection: &mut Connection) -> StoreResult<()> {
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let version: usize =
        transaction.query_row("PRAGMA user_version", [], |row| row.get::<_, u32>(0))? as usize;
    let missing = MIGRATIONS
        .get(version..)
        .ok_or("the database was made by a newer server")?;
    for migration in missing {
        transaction.execute_batch(migration)?;
    }
    transaction.pragma_update(None, "user_version", MIGRATIONS.len() as u32)?;
    transaction.commit()?;
    Ok(())
}

fn progress_of(connection: &Connection, key: &KeyHash) -> rusqlite::Result<Option<Progress>> {
    connection
        .query_row(
            "SELECT revision, progress FROM riders WHERE key_hash = ?1",
            [key],
            |row| {
                Ok(Progress {
                    revision: row.get(0)?,
                    json: row.get(1)?,
                })
            },
        )
        .optional()
}

fn random_code() -> StoreResult<String> {
    let mut bytes = [0; TRANSFER_CODE_LENGTH];
    getrandom::fill(&mut bytes)?;
    let letters = ROOM_CODE_ALPHABET.as_bytes();
    Ok(bytes
        .iter()
        .map(|byte| char::from(letters[usize::from(*byte) % letters.len()]))
        .collect())
}

fn remove_if_present(path: &Path) -> std::io::Result<()> {
    match fs::remove_file(path) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: i64 = 1_800_000_000;
    const DAY: i64 = 86_400;
    const OLD_PHONE: KeyHash = [1; 32];
    const NEW_PHONE: KeyHash = [2; 32];
    const STRANGER: KeyHash = [3; 32];

    fn store() -> (tempfile::TempDir, Store) {
        let folder = tempfile::tempdir().unwrap();
        let store = Store::open(folder.path()).unwrap();
        (folder, store)
    }

    fn revision_of(store: &Store, key: &KeyHash) -> Option<i64> {
        store.load(key).unwrap().map(|progress| progress.revision)
    }

    #[test]
    fn progress_survives_a_restart() {
        let (folder, mut store) = store();
        store
            .save(&OLD_PHONE, 0, r#"{"bike":"matic"}"#, NOW)
            .unwrap();
        drop(store);
        let store = Store::open(folder.path()).unwrap();
        let progress = store.load(&OLD_PHONE).unwrap().unwrap();
        assert_eq!(progress.json, r#"{"bike":"matic"}"#);
    }

    #[test]
    fn an_outdated_save_changes_nothing() {
        let (_folder, mut store) = store();
        store.save(&OLD_PHONE, 0, "{}", NOW).unwrap();
        store.save(&OLD_PHONE, 1, r#"{"a":1}"#, NOW).unwrap();
        let current = Progress {
            revision: 2,
            json: r#"{"a":1}"#.into(),
        };
        let outcome = store.save(&OLD_PHONE, 1, r#"{"a":2}"#, NOW).unwrap();
        assert_eq!(outcome, SaveOutcome::Conflict(current));
        assert_eq!(revision_of(&store, &OLD_PHONE), Some(2));
    }

    #[test]
    fn a_code_moves_the_rider_and_locks_out_the_old_phone() {
        let (_folder, mut store) = store();
        store.save(&OLD_PHONE, 0, r#"{"a":1}"#, NOW).unwrap();
        store.save(&NEW_PHONE, 0, r#"{"b":1}"#, NOW).unwrap();
        let code = store.create_transfer(&OLD_PHONE, NOW).unwrap().unwrap();

        let moved = store.claim_transfer(&code, &NEW_PHONE, NOW).unwrap();
        assert_eq!(moved.unwrap().json, r#"{"a":1}"#);
        assert_eq!(revision_of(&store, &OLD_PHONE), None);
        assert_eq!(
            store.save(&OLD_PHONE, 1, "{}", NOW).unwrap(),
            SaveOutcome::UnknownRider
        );

        assert!(
            store
                .claim_transfer(&code, &NEW_PHONE, NOW)
                .unwrap()
                .is_some()
        );
        assert!(
            store
                .claim_transfer(&code, &STRANGER, NOW)
                .unwrap()
                .is_none()
        );
    }

    #[test]
    fn wrong_replaced_and_expired_codes_move_nothing() {
        let (_folder, mut store) = store();
        assert_eq!(store.create_transfer(&OLD_PHONE, NOW).unwrap(), None);
        store.save(&OLD_PHONE, 0, "{}", NOW).unwrap();
        let replaced = store.create_transfer(&OLD_PHONE, NOW).unwrap().unwrap();
        let code = store.create_transfer(&OLD_PHONE, NOW).unwrap().unwrap();
        let expiry = NOW + TRANSFER_SECONDS;
        for (code, time) in [("AAAAAAAA", NOW), (&*replaced, NOW), (&*code, expiry)] {
            assert_eq!(store.claim_transfer(code, &NEW_PHONE, time).unwrap(), None);
        }
        assert_eq!(revision_of(&store, &OLD_PHONE), Some(1));
        let in_time = store.claim_transfer(&code, &NEW_PHONE, expiry - 1).unwrap();
        assert!(in_time.is_some());
    }

    #[test]
    fn a_backup_can_be_restored() {
        let (folder, mut store) = store();
        store.save(&OLD_PHONE, 0, r#"{"a":1}"#, NOW).unwrap();
        store.maintain(NOW).unwrap();
        store.save(&OLD_PHONE, 1, r#"{"a":2}"#, NOW).unwrap();
        let backup = folder.path().join("backups/progress-2027-01-15.db");

        assert!(
            restore(folder.path(), &backup).is_err(),
            "the server is running"
        );
        drop(store);
        restore(folder.path(), &backup).unwrap();
        let store = Store::open(folder.path()).unwrap();
        assert_eq!(store.load(&OLD_PHONE).unwrap().unwrap().json, r#"{"a":1}"#);
    }

    #[test]
    fn a_damaged_backup_leaves_the_database_alone() {
        let (folder, mut store) = store();
        store.save(&OLD_PHONE, 0, "{}", NOW).unwrap();
        drop(store);
        let damaged = folder.path().join("damaged.db");
        fs::write(&damaged, "not a database").unwrap();
        assert!(restore(folder.path(), &damaged).is_err());
        let store = Store::open(folder.path()).unwrap();
        assert_eq!(revision_of(&store, &OLD_PHONE), Some(1));
    }

    #[test]
    fn only_the_newest_backups_stay() {
        let (folder, store) = store();
        for day in 0..10 {
            store.maintain(NOW + day * DAY).unwrap();
        }
        let mut names: Vec<_> = fs::read_dir(folder.path().join(BACKUP_FOLDER))
            .unwrap()
            .map(|entry| entry.unwrap().file_name().into_string().unwrap())
            .collect();
        names.sort();
        assert_eq!(names.len(), BACKUPS_KEPT);
        assert_eq!(names[0], "progress-2027-01-18.db");
    }

    #[test]
    fn a_newer_database_is_refused() {
        let (folder, store) = store();
        store
            .connection
            .pragma_update(None, "user_version", 99)
            .unwrap();
        drop(store);
        assert!(Store::open(folder.path()).is_err());
    }
}
