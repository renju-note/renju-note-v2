//! An external piskvork engine (Rapfi, say), asked for a move like our own.
//!
//! The child process is kept alive between searches; each search sends the
//! whole position (`BOARD ... DONE`) and reads lines until the move comes.
//! What the engine prints while it thinks is turned into progress, so that
//! its thinking can be shown next to ours:
//!
//! - Rapfi's `MESSAGE Depth d-s | Eval v | Time t | pv...` lines, one per
//!   completed depth, become [`Event::Iteration`] (Rapfi's move labels
//!   number the rows from the top, as piskvork's `x,y`, our engine's from
//!   the bottom; the nodes are the last detail block's `TOTALNODES`), and
//!   the last of them gives the value it settled on. With
//!   [`External::set_multipv`] above 1 it is asked for that many principal
//!   variations (`YXNBEST`), as our engine's `multipv`, and its detail
//!   blocks (`INFO show_detail 2`: `INFO PV k` ... `INFO PV DONE`, one per
//!   variation) become [`Event::RootMove`], their node split unknown (all
//!   zero).
//! - The root report of a KataGomo build that prints one (`MESSAGE KG MOVE
//!   ...` lines, then `MESSAGE KG ROOT ...`, every half second) becomes a
//!   [`Event::RootMove`] per searched move (visits as nodes, all of them
//!   the tree's, its winrate as a value) and an [`Event::Iteration`] for the
//!   most visited.
//!
//! A stop sends `STOP` (Rapfi and engines like it answer with their move;
//! a plain piskvork engine ignores it and is waited for).
//!
//! An engine that answers `QAI HELLO` (ours, the bundled sidecar) speaks
//! the `QAI` extension instead (`quintet_ai_protocol::qai`): it is given
//! every parameter it offers and the node cap before each search, and its
//! `MESSAGE QAI` lines are its root analysis, root moves, iterations and
//! result as they are.

mod reader;

use crate::process::{EngineProcess, NoLine};
use quintet::board::{Board, Player};
use quintet_ai_app_core::{
    EngineParamDto, ParamOverrides, RootAnalysisDto, RootMoveDto, SearchResultDto,
};
use quintet_ai_protocol::board_lines;
use quintet_ai_protocol::qai::{self, Hello, QaiMessage};
use reader::{Progress, Reader};
use std::time::{Duration, Instant};

/// Stands for no time limit with engines that need one.
const DAY: Duration = Duration::from_secs(24 * 3600);

/// What an engine reports while it searches.
#[derive(Debug, Clone, PartialEq)]
pub enum Event {
    /// What the root found before the tree search (`QAI` engines).
    Root(RootAnalysisDto, u64),
    /// One root move's latest value (Rapfi, KataGomo).
    RootMove(RootMoveDto),
    /// Every root move so far (`QAI` engines).
    RootMoves(Vec<RootMoveDto>),
    /// A completed iteration, with the engine's elapsed time when it says.
    Iteration(SearchResultDto, Option<u64>),
}

/// The limits and parameters of one search.
pub struct Request<'a> {
    pub board: &'a Board,
    pub turn: Player,
    /// `None`: no time limit (a day for engines that need one).
    pub time: Option<Duration>,
    /// 0: no cap. Only `QAI` engines take it.
    pub max_nodes: u64,
    /// The changed parameters; only `QAI` engines take them.
    pub params: &'a ParamOverrides,
}

pub struct External {
    process: EngineProcess,
    /// Rapfi answers `ABOUT` with `name="Rapfi"`; only it knows `YXNBEST`.
    rapfi: bool,
    multipv: u32,
    /// The engine's answer to `QAI HELLO`, when it speaks the extension.
    pub hello: Option<Hello>,
    /// The engine's answer to `ABOUT`, when it does not.
    about: Option<String>,
}

impl External {
    /// Spawns `command` and sends `START 15`, waiting up to 30 s for its `OK`
    /// (KataGomo on CoreML compiles its network on its first start: about
    /// 8 s on an M1).
    pub fn connect(command: &str) -> Result<Self, String> {
        let mut process = EngineProcess::spawn(command).map_err(|e| format!("{command}: {e}"))?;
        process.send("START 15")?;
        process.wait_ok(Duration::from_secs(30))?;
        process.send("INFO rule 4")?;
        process.send("INFO max_memory 0")?;
        process.send("INFO game_type 1")?;
        // Rapfi's root moves (an INFO other engines skip).
        process.send("INFO show_detail 2")?;
        let (hello, about) = match say_hello(&mut process)? {
            Greeting::Hello(hello) => (Some(hello), None),
            Greeting::About(about) => (None, Some(about)),
            Greeting::None => (None, None),
        };
        let rapfi = about_field(about.as_deref(), "name").as_deref() == Some("Rapfi");
        Ok(Self {
            process,
            rapfi,
            multipv: 0,
            hello,
            about,
        })
    }

    /// The number of root moves to search exactly, as our engine's
    /// `multipv` (0 or 1: the best alone). Only Rapfi takes it.
    pub fn set_multipv(&mut self, multipv: u32) {
        self.multipv = multipv;
    }

    /// Asks for a move in the position, reporting the engine's thinking as
    /// it comes.
    pub fn search(
        &mut self,
        request: &Request<'_>,
        stop: &dyn Fn() -> bool,
        progress: &mut dyn FnMut(Event),
    ) -> Result<SearchResultDto, String> {
        self.process.wait_until_ready();
        match &self.hello {
            Some(hello) => {
                let params = hello.params.clone();
                self.send_qai_position(request, &params)?
            }
            None => self.send_position(request.board, request.turn, request.time)?,
        }
        let deadline = Instant::now() + request.time.unwrap_or(DAY) + Duration::from_secs(60);
        let mut reader = Reader::new(self.rapfi, self.rapfi && self.multipv > 1);
        let mut stopped = false;
        loop {
            if !stopped && stop() {
                stopped = true;
                self.process.send("STOP")?;
            }
            match self.process.read_line(Duration::from_millis(50)) {
                Ok(line) => {
                    let mut pass = |p: Progress<'_>| {
                        if let Some(e) = p.event() {
                            progress(e)
                        }
                    };
                    if let Some(result) = reader.line(&line, &mut pass) {
                        return result.map_err(|msg| format!("{}: {msg}", self.name()));
                    }
                }
                Err(NoLine::Timeout) => {
                    if Instant::now() > deadline {
                        return Err(format!("{}: no move in time", self.name()));
                    }
                }
                Err(NoLine::Died) => return Err(format!("{}: died", self.name())),
            }
        }
    }

    pub fn name(&self) -> &str {
        &self.process.name
    }

    /// The name and version the engine gives itself; for one that gives no
    /// name, its command's.
    pub fn identity(&self) -> (String, Option<String>) {
        if let Some(hello) = &self.hello {
            return (hello.name.clone(), Some(hello.version.clone()));
        }
        let field = |key| about_field(self.about.as_deref(), key);
        (
            field("name").unwrap_or_else(|| self.name().to_string()),
            field("version"),
        )
    }

    /// For a `QAI` engine: every parameter it offers (the changed ones and
    /// the defaults), the clock as the extension reads it, then the
    /// position, always as `BOARD`.
    fn send_qai_position(
        &mut self,
        request: &Request<'_>,
        offered: &[EngineParamDto],
    ) -> Result<(), String> {
        let p = &mut self.process;
        for param in offered {
            let value = request
                .params
                .get(&param.name)
                .copied()
                .unwrap_or(param.default_value);
            p.send(&qai::param_info(&param.name, value))?;
        }
        let turn_ms = request.time.map_or(0, |t| t.as_millis().max(1));
        p.send(&format!("INFO timeout_turn {turn_ms}"))?;
        p.send(&format!("INFO max_node {}", request.max_nodes))?;
        p.send("BOARD")?;
        for line in board_lines(request.board, request.turn) {
            p.send(&line)?;
        }
        p.send("DONE")
    }

    /// The clock, then the position: `BEGIN` on an empty board, else
    /// `BOARD`; for Rapfi with `multipv` above 1, `YXBOARD` and `YXNBEST`.
    fn send_position(
        &mut self,
        board: &Board,
        turn: Player,
        time: Option<Duration>,
    ) -> Result<(), String> {
        let time = time.unwrap_or(DAY);
        let p = &mut self.process;
        p.send(&format!("INFO timeout_turn {}", time.as_millis()))?;
        p.send(&format!("INFO timeout_match {}", DAY.as_millis()))?;
        p.send(&format!("INFO time_left {}", DAY.as_millis()))?;
        let nbest = self.rapfi && self.multipv > 1;
        if board.empty_points().count() == 225 && !nbest {
            return p.send("BEGIN");
        }
        p.send(if nbest { "YXBOARD" } else { "BOARD" })?;
        for line in board_lines(board, turn) {
            p.send(&line)?;
        }
        p.send("DONE")?;
        if nbest {
            p.send(&format!("YXNBEST {}", self.multipv))?;
        }
        Ok(())
    }
}

/// How an engine answers `QAI HELLO` and `ABOUT`.
enum Greeting {
    Hello(Hello),
    About(String),
    None,
}

/// The value of `key="value"` in an answer to `ABOUT`, unless it is empty.
fn about_field(about: Option<&str>, key: &str) -> Option<String> {
    let mut rest = about?;
    while let Some((name, after)) = rest.split_once('=') {
        // The value, in quotes: what follows it starts the next field.
        let (value, next) = after.trim_start().strip_prefix('"')?.split_once('"')?;
        if name.trim_matches(|c: char| c == ',' || c.is_whitespace()) == key {
            return Some(value.trim().to_string()).filter(|v| !v.is_empty());
        }
        rest = next;
    }
    None
}

/// Sends `QAI HELLO`, then `ABOUT`: an engine that speaks the extension
/// answers the first; any other answers `ABOUT` (and perhaps `UNKNOWN`
/// first) without it.
fn say_hello(process: &mut EngineProcess) -> Result<Greeting, String> {
    process.send(qai::HELLO)?;
    process.send("ABOUT")?;
    let deadline = Instant::now() + Duration::from_secs(5);
    while Instant::now() < deadline {
        match process.read_line(Duration::from_millis(100)) {
            Ok(line) => match QaiMessage::parse(&line) {
                Some(Ok(QaiMessage::Hello(hello))) => {
                    if hello.protocol != qai::VERSION {
                        return Err(format!(
                            "{} speaks version {} of the QAI extension, this GUI {}",
                            hello.name,
                            hello.protocol,
                            qai::VERSION
                        ));
                    }
                    // Its answer to ABOUT follows.
                    let _ = process.read_line(Duration::from_secs(1));
                    return Ok(Greeting::Hello(hello));
                }
                Some(_) => {}
                None if line.contains("name=") && !line.starts_with("MESSAGE") => {
                    return Ok(Greeting::About(line));
                }
                None => {}
            },
            Err(NoLine::Timeout) => {}
            Err(NoLine::Died) => return Err(format!("{} died", process.name)),
        }
    }
    Ok(Greeting::None)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn about_fields() {
        let about = Some(r#"name="Rapfi", version="0.43.01", author="A, B", country="" "#);
        let field = |key| about_field(about, key);
        assert_eq!(field("name").as_deref(), Some("Rapfi"));
        assert_eq!(field("version").as_deref(), Some("0.43.01"));
        assert_eq!(field("country"), None);
        assert_eq!(field("ion"), None);
        assert_eq!(about_field(Some("name=X"), "name"), None);
        assert_eq!(about_field(None, "name"), None);
    }

    /// Drives the engine `QUINTET_AI_ENGINE` names (the sidecar), if set:
    /// `QUINTET_AI_ENGINE=$PWD/target/release/quintet-ai cargo test -p quintet-ai-tauri`.
    #[test]
    fn the_sidecar_searches_and_stops() {
        let Ok(command) = std::env::var("QUINTET_AI_ENGINE") else {
            return;
        };
        let mut engine = External::connect(&command).unwrap();
        let hello = engine.hello.clone().expect("the sidecar speaks QAI");
        assert!(hello.params.iter().any(|p| p.name == "multipv"));
        assert_eq!(engine.identity(), (hello.name, Some(hello.version)));
        let board: Board = "H8,I9,J10".parse().unwrap();
        let params = ParamOverrides::from([("multipv".to_string(), 225)]);
        let request = Request {
            board: &board,
            turn: Player::White,
            time: None,
            max_nodes: 0,
            params: &params,
        };
        let start = Instant::now();
        let stop = || start.elapsed() > Duration::from_millis(500);
        let mut events = vec![];
        let result = engine
            .search(&request, &stop, &mut |e| events.push(e))
            .unwrap();
        assert!(start.elapsed() < Duration::from_secs(5));
        assert!(result.best.is_some() && result.nodes > 0);
        assert!(matches!(events[0], Event::Root(..)));
        assert!(
            events
                .iter()
                .any(|e| matches!(e, Event::RootMoves(m) if m.len() > 1))
        );
    }
}
