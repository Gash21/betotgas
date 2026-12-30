use serde::{Deserialize, Serialize};

pub const PROTOCOL_VERSION: u32 = 1;
pub const ROOM_CODE_LENGTH: usize = 6;
pub const RIDE_STATE_BYTES: usize = 16;
const ROOM_CODE_ALPHABET: &str = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const RIDE_STATE_TYPE: u8 = 1;
const SNAPSHOT_TYPE: u8 = 2;
const MAX_NAME_CHARS: usize = 12;

/// A ride state without its type byte, relayed exactly as the rider sent it.
pub type RelayedState = [u8; RIDE_STATE_BYTES - 1];

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum ClientMessage {
    Join {
        version: u32,
        name: String,
        color: String,
    },
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum RejectReason {
    Full,
    Version,
    Invalid,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct RosterEntry {
    pub id: u8,
    pub name: String,
    pub color: String,
}

#[derive(Serialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum ServerMessage<'a> {
    Welcome { id: u8 },
    Roster { players: &'a [RosterEntry] },
    Rejected { reason: RejectReason },
}

impl ServerMessage<'_> {
    pub fn to_json(&self) -> String {
        serde_json::to_string(self).expect("server messages always serialize")
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Profile {
    pub name: String,
    pub color: String,
}

pub fn parse_join(text: &str) -> Result<Profile, RejectReason> {
    let ClientMessage::Join {
        version,
        name,
        color,
    } = serde_json::from_str(text).map_err(|_| RejectReason::Invalid)?;
    if version != PROTOCOL_VERSION {
        return Err(RejectReason::Version);
    }
    let name = name.trim();
    let name_is_valid =
        (1..=MAX_NAME_CHARS).contains(&name.chars().count()) && !name.chars().any(char::is_control);
    if !name_is_valid || !is_hex_color(&color) {
        return Err(RejectReason::Invalid);
    }
    Ok(Profile {
        name: name.to_owned(),
        color: color.to_ascii_lowercase(),
    })
}

fn is_hex_color(color: &str) -> bool {
    color.len() == 7
        && color.starts_with('#')
        && color[1..].bytes().all(|byte| byte.is_ascii_hexdigit())
}

pub fn is_room_code(code: &str) -> bool {
    code.len() == ROOM_CODE_LENGTH && code.chars().all(|c| ROOM_CODE_ALPHABET.contains(c))
}

pub fn parse_ride_state(frame: &[u8]) -> Option<RelayedState> {
    match frame.split_first() {
        Some((&RIDE_STATE_TYPE, state)) => state.try_into().ok(),
        _ => None,
    }
}

pub fn encode_snapshot(server_milliseconds: u32, states: &[(u8, RelayedState)]) -> Vec<u8> {
    let mut frame = Vec::with_capacity(6 + states.len() * RIDE_STATE_BYTES);
    frame.push(SNAPSHOT_TYPE);
    frame.push(states.len() as u8);
    frame.extend_from_slice(&server_milliseconds.to_le_bytes());
    for (player_id, state) in states {
        frame.push(*player_id);
        frame.extend_from_slice(state);
    }
    frame
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fixture_bytes(message: &str) -> Vec<u8> {
        let fixtures: serde_json::Value =
            serde_json::from_str(include_str!("../../docs/protocol-fixtures.json")).unwrap();
        let hex = fixtures[message]["hex"].as_str().unwrap();
        (0..hex.len())
            .step_by(2)
            .map(|index| u8::from_str_radix(&hex[index..index + 2], 16).unwrap())
            .collect()
    }

    #[test]
    fn snapshot_matches_the_shared_fixture() {
        let state = parse_ride_state(&fixture_bytes("rideState")).unwrap();
        assert_eq!(
            encode_snapshot(1000, &[(3, state)]),
            fixture_bytes("snapshot")
        );
    }

    #[test]
    fn rejects_ride_states_with_the_wrong_type_or_length() {
        let mut frame = fixture_bytes("rideState");
        assert!(parse_ride_state(&frame[..15]).is_none());
        assert!(parse_ride_state(&[]).is_none());
        frame[0] = 9;
        assert!(parse_ride_state(&frame).is_none());
    }

    #[test]
    fn join_is_trimmed_and_checked() {
        let profile =
            parse_join(r##"{"type":"join","version":1,"name":" Aris ","color":"#D8342B"}"##);
        assert_eq!(
            profile,
            Ok(Profile {
                name: "Aris".into(),
                color: "#d8342b".into()
            })
        );
        for (text, reason) in [
            (
                r##"{"type":"join","version":9,"name":"A","color":"#d8342b"}"##,
                RejectReason::Version,
            ),
            (
                r##"{"type":"join","version":1,"name":" ","color":"#d8342b"}"##,
                RejectReason::Invalid,
            ),
            (
                r##"{"type":"join","version":1,"name":"A","color":"red"}"##,
                RejectReason::Invalid,
            ),
            ("not json", RejectReason::Invalid),
        ] {
            assert_eq!(parse_join(text), Err(reason));
        }
    }

    #[test]
    fn room_codes_skip_lookalike_characters() {
        assert!(is_room_code("ABC234"));
        assert!(!is_room_code("ABC10O"));
        assert!(!is_room_code("abc234"));
        assert!(!is_room_code("ABC23"));
    }
}
