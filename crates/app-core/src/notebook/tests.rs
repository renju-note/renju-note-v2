use super::*;
use serde_json::json;

const SCHEMA_FILE: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../app/public/schemas/notebook-v1.schema.json"
);

/// A notebook with every property of the format.
fn full() -> Value {
    json!({
        "$schema": SCHEMA_URL,
        "format": "renju-note",
        "version": 1,
        "game": {
            "black": { "name": "Player B" },
            "white": { "name": "Player W" },
            "tournament": "Old Cup",
            "round": "1",
            "date": "2001",
            "rule": "Classic",
            "opening": "I4",
            "result": "black",
            "note": "From the database.",
            "source": {
                "kind": "renjunet", "id": 12, "alt": "i8", "swap": "R",
                "blackTime": 30, "whiteTime": 25
            }
        },
        // Black's three G8-I8, with White far away.
        "moves": ["G8", "A1", "H8", "A3", "I8", "O15"],
        "variations": [["G8", "A1", "I7"], ["H8", "I9"]],
        "positions": [
            { "moves": [], "comment": "The start.\nTwo lines." },
            {
                "moves": ["G8", "A1", "H8", "A3", "I8", "O15"],
                "analyses": [
                    analysis("X", Some("1.0"), 100),
                    {
                        "engine": { "name": "Y", "version": null },
                        "best": "J8", "pv": [], "winRate": 1.0, "mateIn": 3,
                        "nodes": 0, "elapsedMs": 1, "depth": 0
                    }
                ],
                "mates": [mate("black", &["C3"], &["J8"])]
            },
            // Off the game's moves.
            { "moves": ["H8", "I9"], "comment": "Another opening." }
        ]
    })
}

fn analysis(name: &str, version: Option<&str>, nodes: u64) -> Value {
    json!({
        "engine": { "name": name, "version": version },
        "best": "J8", "pv": ["J8", "K8"],
        "winRate": 0.618, "value": 120,
        "nodes": nodes, "elapsedMs": 5000, "depth": 14,
        "limits": { "timeMs": 5000, "maxNodes": null },
        "analyzedAt": "2026-12-22T10:00:00.000Z"
    })
}

fn mate(attacker: &str, white: &[&str], line: &[&str]) -> Value {
    json!({
        "attacker": attacker,
        "addedStones": { "black": [], "white": white },
        "query": {
            "mode": "vctDfpns", "limit": 10, "threatLimit": 2,
            "maxNodes": null, "timeMs": 5000,
            "shortest": false, "dropRedundantFour": true
        },
        "line": line,
        "end": { "kind": "fours", "first": "F8", "second": "K8" },
        "nodes": 12345, "elapsedMs": 320
    })
}

/// A notebook of no moves with these positions.
fn with_positions(positions: Value) -> Value {
    json!({ "format": "renju-note", "version": 1, "moves": [], "positions": positions })
}

fn read(value: &Value) -> Result<Notebook, String> {
    parse(&value.to_string())
}

fn written(value: &Value) -> Value {
    let text = format(read(value).unwrap()).unwrap();
    serde_json::from_str(&text).unwrap()
}

fn error(value: &Value) -> String {
    read(value).unwrap_err()
}

fn schema() -> Value {
    schemars::generate::SchemaSettings::draft2020_12()
        .with(|s| s.contract = schemars::generate::Contract::Deserialize)
        .into_generator()
        .into_root_schema_for::<Notebook>()
        .to_value()
}

/// The published schema is the types' own. After a change of the types:
/// `UPDATE_SCHEMA=1 cargo test -p quintet-ai-app-core schema`.
#[test]
fn schema_file_is_up_to_date() {
    let mut schema = schema();
    schema["$id"] = json!(SCHEMA_URL);
    schema["title"] = json!("Renju Note notebook");
    let text = serde_json::to_string_pretty(&schema).unwrap() + "\n";
    if std::env::var_os("UPDATE_SCHEMA").is_some() {
        std::fs::write(SCHEMA_FILE, &text).unwrap();
    }
    let file = std::fs::read_to_string(SCHEMA_FILE).unwrap_or_default();
    assert!(
        file.replace("\r\n", "\n") == text,
        "{SCHEMA_FILE} is out of date: run the tests with UPDATE_SCHEMA=1"
    );
}

#[test]
fn schema_and_parser_agree() {
    let validator = jsonschema::validator_for(&schema()).unwrap();
    let both = |value: &Value, valid: bool| {
        assert_eq!(validator.is_valid(value), valid, "schema: {value}");
        assert_eq!(read(value).is_ok(), valid, "parser: {value}");
    };
    both(&full(), true);
    both(&written(&full()), true);
    both(&with_positions(json!([])), true);

    let position = |key: &str, value: Value| {
        with_positions(json!([{ "moves": ["H8"], "analyses": [{
            "engine": { "name": "X" }, "nodes": 1, "elapsedMs": 1, "depth": 1,
            key: value,
        }] }]))
    };
    both(&position("winRate", json!(1)), true);
    both(&position("winRate", json!(1.5)), false);
    both(&position("nodes", json!(-1)), false);
    both(&position("best", json!("I9")), true);
    for bad in ["h8", "P1", "A16", "A0", "H08", "H8 ", ""] {
        both(&position("best", json!(bad)), false);
    }
    both(&position("analyzedAt", json!("2026-12-22T10:00:00Z")), true);
    for bad in ["2026-12-22", "2026-12-22T10:00:00+09:00"] {
        both(&position("analyzedAt", json!(bad)), false);
    }
    let mut both_values = position("value", json!(1));
    both_values["positions"][0]["analyses"][0]["mateIn"] = json!(3);
    both(&both_values, false);
    both_values["positions"][0]["analyses"][0]["value"] = json!(null);
    both(&both_values, true);

    for (key, bad) in [
        ("line", json!([])),
        ("attacker", json!("red")),
        ("end", json!({ "kind": "fours", "first": "F8" })),
        ("end", json!({ "kind": "other" })),
        (
            "query",
            json!({ "mode": "vcf", "limit": 300, "threatLimit": 1 }),
        ),
    ] {
        let mut value = full();
        value["positions"][1]["mates"][0][key] = bad;
        both(&value, false);
    }
    for key in ["format", "version", "moves"] {
        let mut value = full();
        value.as_object_mut().unwrap().remove(key);
        both(&value, false);
    }
}

#[test]
fn a_full_notebook_round_trips() {
    assert_eq!(written(&full()), full());
    let text = format(read(&full()).unwrap()).unwrap();
    assert_eq!(
        parse(&format!("\u{feff}{text}")).unwrap(),
        parse(&text).unwrap()
    );
}

#[test]
fn unknown_properties_are_kept_everywhere() {
    fn add(value: &mut Value) {
        match value {
            Value::Object(map) => {
                map.values_mut().for_each(add);
                map.insert("zNew".into(), json!({ "a": [1, 0.5, null, u64::MAX] }));
            }
            Value::Array(items) => items.iter_mut().for_each(add),
            _ => {}
        }
    }
    let mut value = full();
    add(&mut value);
    assert_eq!(written(&value), value);
}

#[test]
fn other_files_are_refused() {
    assert!(parse("H8,I9").unwrap_err().starts_with("not a JSON file"));
    assert!(error(&json!([1])).starts_with("not a notebook"));
    assert!(error(&json!({ "format": "other", "version": 1 })).starts_with("not a notebook"));
    // Whatever its shape is.
    let newer = json!({ "format": "renju-note", "version": 2, "moves": "?" });
    assert!(error(&newer).contains("newer"));
    let zero = json!({ "format": "renju-note", "version": 0, "moves": [] });
    assert!(error(&zero).contains("version"));
}

#[test]
fn errors_say_where() {
    let mut value = full();
    value["positions"][2]["moves"] = json!(["H8", "H8"]);
    assert_eq!(error(&value), "positions[2].moves: move 2: H8 is not legal");
    let mut value = full();
    value["positions"][1]["analyses"][0]["best"] = json!("Z1");
    assert_eq!(
        error(&value),
        "positions[1].analyses[0].best: \"Z1\" is not a point (A1 to O15)"
    );
    let mut value = full();
    value["moves"] = json!(["H8", "H8"]);
    assert_eq!(error(&value), "moves: move 2: H8 is not legal");
    // The added stone is on a stone of the position.
    let mut value = full();
    value["positions"][1]["mates"][0] = mate("black", &["H8"], &["J8"]);
    assert!(error(&value).starts_with("positions[1].mates[0]."));
}

#[test]
fn forbidden_moves_are_refused() {
    // H8 makes two threes.
    let moves = json!(["G8", "A1", "I8", "A3", "H7", "O15", "H9", "O13", "H8"]);
    let value = json!({ "format": "renju-note", "version": 1, "moves": moves });
    assert_eq!(error(&value), "moves: move 9: H8 is not legal");
}

#[test]
fn a_mate_of_the_side_not_to_move_follows_a_pass() {
    // After five moves White is to move: Black mates after a pass.
    let moves = json!(["G8", "A1", "H8", "A3", "I8"]);
    let at = |m: Value| with_positions(json!([{ "moves": moves, "mates": [m] }]));
    assert!(read(&at(mate("black", &[], &["J8", "K8", "F8"]))).is_ok());
    // Played by White, K8 and F8 would be no five, and L8 goes on.
    assert!(read(&at(mate("white", &[], &["J8", "K8", "F8", "L8"]))).is_ok());
    assert!(error(&at(mate("black", &[], &["J8", "K8", "F8", "L8"]))).contains("over"));
}

#[test]
fn positions_given_twice_are_merged() {
    // Two results with as many nodes, the later one by a fraction first.
    let mut new = analysis("X", Some("1.0"), 100);
    new["analyzedAt"] = json!("2026-12-22T10:00:00.250Z");
    let mut old = analysis("X", Some("1.0"), 100);
    old["depth"] = json!(1);
    old["analyzedAt"] = json!("2026-12-22T10:00:00Z");
    let value = with_positions(json!([
        { "moves": ["H8"], "comment": "One", "analyses": [
            new,
            analysis("X", Some("1.1"), 50),
            analysis("Z", None, 7),
        ] },
        { "moves": ["I9"] },
        { "moves": ["H8"], "comment": "Two", "analyses": [
            old,
            analysis("X", Some("1.1"), 49),
            analysis("Z", None, 8),
        ] },
        { "moves": ["H8"], "comment": "" },
    ]));
    let notebook = read(&value).unwrap();
    assert_eq!(notebook.positions.len(), 1);
    let position = &notebook.positions[0];
    assert_eq!(position.comment.as_deref(), Some("One\n\nTwo"));
    let kept: Vec<_> = position
        .analyses
        .iter()
        .map(|a| (a.engine.name.as_str(), a.nodes, a.depth))
        .collect();
    assert_eq!(kept, [("X", 100, 14), ("X", 50, 14), ("Z", 8, 14)]);
}

#[test]
fn a_position_keeps_the_last_mate_of_an_attacker_and_stones() {
    let moves = json!(["G8", "A1", "H8", "A3", "I8", "O15"]);
    let value = with_positions(json!([{ "moves": moves, "mates": [
        mate("black", &["C3", "D5"], &["J8"]),
        mate("black", &["D5", "C3"], &["F8"]),
        mate("black", &["C3"], &["J8"]),
    ] }]));
    let mates = read(&value).unwrap().positions.remove(0).mates;
    assert_eq!(mates.len(), 2);
    assert_eq!(mates[0].line[0].0.to_string(), "F8");
}

#[test]
fn variations_are_whole_lines() {
    let file = json!({
        "format": "renju-note", "version": 1,
        "moves": ["H8", "H9"],
        "variations": [
            ["H8"],
            ["H8", "I9"],
            ["H8", "H9", "J8"],
            ["H8", "I9", "J8"],
            ["H8", "I9", "J8"],
            ["H8", "H9"]
        ],
        // A file from before variations: one on none of the lines.
        "positions": [
            { "moves": ["H8", "I9"], "comment": "On a variation." },
            { "moves": ["A1"], "comment": "Off the lines." },
            { "moves": ["B1"] }
        ]
    });
    assert_eq!(
        written(&file)["variations"],
        json!([["H8", "H9", "J8"], ["H8", "I9", "J8"], ["A1"]])
    );
}

#[test]
fn a_game_without_variations_has_none_in_its_file() {
    let file = json!({ "format": "renju-note", "version": 1, "moves": ["H8"] });
    assert!(written(&file).get("variations").is_none());
}

#[test]
fn variations_must_be_legal() {
    let file = json!({
        "format": "renju-note", "version": 1, "moves": [],
        "variations": [["H8"], ["H8", "H8"]]
    });
    assert_eq!(error(&file), "variations[1]: move 2: H8 is not legal");
}
