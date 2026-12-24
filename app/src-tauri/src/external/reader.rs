//! Reads what a piskvork engine prints during a search: its move, and its
//! thinking before it in the formats of Rapfi, KataGomo and the `QAI`
//! extension.

use super::Event;
use quintet::board::{Point, Points};
use quintet_ai_app_core::{NodeSplitDto as NodeSplit, PointDto, RootMoveDto, SearchResultDto};
use quintet_ai_protocol::qai::QaiMessage;
use quintet_ai_protocol::value::{self, Value, mate_in, mated_in};
use quintet_ai_protocol::{BOARD_SIZE, Coord};

/// The engine's results as Rapfi's and KataGomo's lines give them, before
/// they become the frontend's types.
#[derive(Debug, Clone, PartialEq)]
pub struct SearchResult {
    best: Option<Point>,
    pv: Vec<Point>,
    nodes: u64,
    split: NodeSplit,
    depth: u32,
    value: Option<Value>,
}

impl SearchResult {
    fn to_dto(&self) -> SearchResultDto {
        SearchResultDto {
            best: self.best.map(PointDto::from),
            pv: self.pv.iter().copied().map(PointDto::from).collect(),
            nodes: self.nodes,
            split: self.split,
            depth: self.depth,
            value: self.value,
            win_rate: self.value.map(value::win_rate),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct RootMove {
    point: Point,
    depth: u32,
    value: Value,
    upper_bound: bool,
    nodes: u64,
    split: NodeSplit,
}

impl RootMove {
    fn to_dto(self) -> RootMoveDto {
        RootMoveDto {
            point: self.point.into(),
            depth: self.depth,
            value: self.value,
            win_rate: value::win_rate(self.value),
            upper_bound: self.upper_bound,
            nodes: self.nodes,
            split: self.split,
        }
    }
}

/// What a reader passes on as the lines come.
pub enum Progress<'a> {
    RootMove(&'a RootMove),
    Iteration(&'a SearchResult),
    Qai(QaiMessage),
}

impl Progress<'_> {
    pub fn event(self) -> Option<Event> {
        Some(match self {
            Progress::RootMove(m) => Event::RootMove(m.to_dto()),
            Progress::Iteration(r) => Event::Iteration(r.to_dto(), None),
            Progress::Qai(QaiMessage::Root {
                analysis,
                elapsed_ms,
            }) => Event::Root(analysis, elapsed_ms),
            Progress::Qai(QaiMessage::RootMoves { moves }) => Event::RootMoves(moves),
            Progress::Qai(QaiMessage::Iteration { result, elapsed_ms }) => {
                Event::Iteration(result, Some(elapsed_ms))
            }
            Progress::Qai(_) => return None,
        })
    }
}

/// What one search's lines have said so far.
#[derive(Default)]
pub struct Reader {
    /// Whether the engine is Rapfi, whose depth lines number the rows from
    /// the top (ours, from the bottom).
    rapfi: bool,
    /// Whether Rapfi's detail blocks become root moves: only when it reads
    /// several PVs. With one, each depth's block is the best move alone,
    /// and moves that were best at shallower depths would stay behind with
    /// their old values.
    detail_moves: bool,
    /// The last iteration: the result unless the move says otherwise.
    last: Option<SearchResult>,
    /// Rapfi's closing node counts.
    counts: Option<RapfiNodes>,
    /// Rapfi's detail block being read: `INFO key value` lines.
    detail: Vec<(String, String)>,
    /// The search's nodes so far, from the last detail block's
    /// `TOTALNODES`: Rapfi's depth lines do not say.
    total_nodes: u64,
    /// KataGomo's root report being read.
    kg_moves: Vec<(RootMove, Vec<Point>)>,
    /// A `QAI` engine's result, printed just before its move.
    qai_result: Option<SearchResultDto>,
}

impl Reader {
    /// For Rapfi if `rapfi`, its detail blocks read as root moves if
    /// `detail_moves`; for any other engine, neither.
    pub fn new(rapfi: bool, detail_moves: bool) -> Self {
        Self {
            rapfi,
            detail_moves,
            ..Self::default()
        }
    }

    /// Takes one line: the result once the move (or an error) comes.
    pub fn line(
        &mut self,
        line: &str,
        progress: &mut dyn FnMut(Progress<'_>),
    ) -> Option<Result<SearchResultDto, String>> {
        if let Ok(c) = Coord::parse(line) {
            let best = c.to_point();
            return Some(Ok(match self.qai_result.take() {
                Some(r) if r.best == Some(best.into()) => r,
                _ => self.result(best).to_dto(),
            }));
        }
        if let Some(message) = QaiMessage::parse(line) {
            match message {
                Ok(QaiMessage::Result { result, .. }) => self.qai_result = Some(result),
                Ok(m) => progress(Progress::Qai(m)),
                Err(e) => return Some(Err(e)),
            }
            return None;
        }
        if let Some(msg) = line.strip_prefix("ERROR") {
            return Some(Err(msg.trim().to_string()));
        }
        if let Some(c) = parse_node_line(line) {
            self.counts = Some(c);
        }
        if let Some(rest) = line.strip_prefix("INFO ") {
            self.detail_line(rest, progress);
        } else if let Some(msg) = line.strip_prefix("MESSAGE") {
            let msg = msg.trim();
            if let Some(mut r) = parse_depth_line(msg, self.rapfi) {
                r.nodes = self.total_nodes;
                progress(Progress::Iteration(&r));
                self.last = Some(r);
            } else if let Some(kg) = msg.strip_prefix("KG ") {
                self.katagomo_line(kg, progress);
            }
        }
        None
    }

    fn result(&mut self, best: Point) -> SearchResult {
        let mut result = self.last.take().unwrap_or(SearchResult {
            best: None,
            pv: vec![],
            nodes: 0,
            split: Default::default(),
            depth: 0,
            value: None,
        });
        // The engine may play something other than the line it last printed.
        if result.pv.first() != Some(&best) {
            result.pv = vec![best];
        }
        result.best = Some(best);
        if let Some(c) = self.counts {
            (result.nodes, result.split) = c.split();
        }
        result
    }

    /// Rapfi's `INFO PV k`, its fields, then `INFO PV DONE`: one root move.
    fn detail_line(&mut self, rest: &str, progress: &mut dyn FnMut(Progress<'_>)) {
        let (key, value) = rest.split_once(' ').unwrap_or((rest, ""));
        match (key, value.trim()) {
            ("PV", "DONE") => {
                if let Some(m) = rapfi_root_move(&self.detail).filter(|_| self.detail_moves) {
                    progress(Progress::RootMove(&m));
                }
                self.detail.clear();
            }
            ("PV", _) => self.detail.clear(),
            ("TOTALNODES", n) => {
                self.total_nodes = n.parse().unwrap_or(self.total_nodes);
            }
            (key, value) => self.detail.push((key.to_string(), value.to_string())),
        }
    }

    /// KataGomo's `MOVE x,y visits n winrate w prior p pv ...` lines, then
    /// `ROOT visits n winrate w`.
    fn katagomo_line(&mut self, kg: &str, progress: &mut dyn FnMut(Progress<'_>)) {
        if let Some(rest) = kg.strip_prefix("MOVE ") {
            if let Some(m) = parse_kg_move(rest) {
                self.kg_moves.push(m);
            }
            return;
        }
        let Some(rest) = kg.strip_prefix("ROOT ") else {
            return;
        };
        let moves = std::mem::take(&mut self.kg_moves);
        for (m, _) in &moves {
            progress(Progress::RootMove(m));
        }
        let fields = kg_fields(rest);
        let best = moves.iter().max_by_key(|(m, _)| m.nodes);
        let pv = best.map(|(_, pv)| pv.clone()).unwrap_or_default();
        let r = SearchResult {
            best: pv.first().copied(),
            depth: pv.len() as u32,
            pv,
            nodes: fields.visits.unwrap_or(0),
            split: NodeSplit {
                tree: fields.visits.unwrap_or(0),
                ..Default::default()
            },
            value: fields.winrate.map(value::from_win_rate),
        };
        progress(Progress::Iteration(&r));
        self.last = Some(r);
    }
}

/// A root move from Rapfi's detail block: its first move, depth, value and
/// nodes (exact: Rapfi prints the block only for a finished PV).
fn rapfi_root_move(detail: &[(String, String)]) -> Option<RootMove> {
    let get = |key: &str| {
        detail
            .iter()
            .find(|(k, _)| k == key)
            .map(|(_, v)| v.as_str())
    };
    let point = Coord::parse(get("BESTLINE")?.split_whitespace().next()?)
        .ok()?
        .to_point();
    Some(RootMove {
        point,
        depth: get("DEPTH").and_then(|d| d.parse().ok()).unwrap_or(0),
        value: rapfi_value(get("EVAL")?.parse().ok()?),
        upper_bound: false,
        nodes: get("NODES").and_then(|n| n.parse().ok()).unwrap_or(0),
        split: Default::default(),
    })
}

/// Rapfi's raw value (its mates are `30000 - plies`, as ours) on our scale.
fn rapfi_value(v: i32) -> Value {
    const RAPFI_MATE: i32 = 30_000;
    const RAPFI_MATE_IN_MAX_PLY: i32 = RAPFI_MATE - 500;
    if v >= RAPFI_MATE_IN_MAX_PLY {
        mate_in((RAPFI_MATE - v) as u32)
    } else if v <= -RAPFI_MATE_IN_MAX_PLY {
        mated_in((RAPFI_MATE + v) as u32)
    } else {
        v.clamp(-value::EVAL_MAX, value::EVAL_MAX)
    }
}

#[derive(Default)]
struct KgFields {
    visits: Option<u64>,
    winrate: Option<f64>,
}

/// `x,y visits n winrate w prior p pv x,y ...`: the move (its visits as
/// nodes, its winrate as a value; the depth is its PV's length) and its PV.
fn parse_kg_move(rest: &str) -> Option<(RootMove, Vec<Point>)> {
    let (first, rest) = rest.split_once(' ')?;
    let point = Coord::parse(first).ok()?.to_point();
    let fields = kg_fields(rest);
    let pv: Vec<Point> = rest
        .split_once(" pv")
        .map(|(_, pv)| {
            pv.split_whitespace()
                .filter_map(|c| Coord::parse(c).ok())
                .map(|c| c.to_point())
                .collect()
        })
        .unwrap_or_default();
    let m = RootMove {
        point,
        depth: pv.len() as u32,
        value: value::from_win_rate(fields.winrate?),
        upper_bound: false,
        nodes: fields.visits?,
        // MCTS visits are tree nodes: there is no quiescence search.
        split: NodeSplit {
            tree: fields.visits?,
            ..Default::default()
        },
    };
    Some((m, pv))
}

/// `visits n winrate w ...`, up to the PV.
fn kg_fields(rest: &str) -> KgFields {
    let words: Vec<&str> = rest.split_whitespace().take_while(|w| *w != "pv").collect();
    let mut f = KgFields::default();
    for pair in words.chunks(2) {
        match pair {
            ["visits", n] => f.visits = n.parse().ok(),
            ["winrate", w] => f.winrate = w.parse().ok(),
            _ => {}
        }
    }
    f
}

/// Rapfi's `Depth 7-6 | Eval -139 | Time 2ms | H10 G12 G9`, its rows
/// numbered from the top when `rows_from_top` (Rapfi's own lines; ours,
/// `piskvork::search_line`, are in quintet's notation).
fn parse_depth_line(msg: &str, rows_from_top: bool) -> Option<SearchResult> {
    let msg = msg.strip_prefix("[Pondering] ").unwrap_or(msg);
    let mut fields = msg.split('|').map(str::trim);
    let depth = fields
        .next()?
        .strip_prefix("Depth ")?
        .split('-')
        .next()?
        .parse::<u32>()
        .ok()?;
    let value = parse_value(fields.next()?.strip_prefix("Eval ")?)?;
    let _time = fields.next()?;
    let pv: Vec<Point> = fields
        .next()
        .map(|s| s.split_whitespace().collect::<Vec<_>>().join(","))
        .filter(|s| !s.is_empty())
        .and_then(|s| s.parse::<Points>().ok())
        .map(|p| {
            p.0.into_iter()
                .map(|p| match rows_from_top {
                    true => Point::new(p.x(), BOARD_SIZE - 1 - p.y()).expect("point on board"),
                    false => p,
                })
                .collect()
        })
        .unwrap_or_default();
    Some(SearchResult {
        best: pv.first().copied(),
        pv,
        nodes: 0,
        split: Default::default(),
        depth,
        value: Some(value),
    })
}

/// The exact node counts of the closing line of a Rapfi build that prints
/// them.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct RapfiNodes {
    /// All nodes, as Rapfi counts them: a leaf twice, once in `search`
    /// and once in the quiescence search.
    nodes: u64,
    /// Of `nodes`, the VCF quiescence search's (`vcfsearch`, `vcfdefend`),
    /// the tree's leaves included.
    qnodes: u64,
    /// Of `nodes`, `search`'s nodes at depth 0 or below, which go on into
    /// the quiescence search: the leaves `qnodes` counts again. `None`
    /// from a build of the patch before it counted them.
    leaves: Option<u64>,
}

impl RapfiNodes {
    /// The nodes and their split as we count them: each leaf once, in the
    /// quiescence search, so that `tree` is the inner nodes alone.
    /// Without the leaves, `tree` still holds them, as Rapfi counts.
    fn split(self) -> (u64, NodeSplit) {
        let leaves = self.leaves.unwrap_or(0);
        let nodes = self.nodes.saturating_sub(leaves);
        let split = NodeSplit {
            tree: nodes.saturating_sub(self.qnodes),
            quiescence: self.qnodes,
            mate: 0,
            leaves,
        };
        (nodes, split)
    }
}

/// [`RapfiNodes`] from the closing line:
/// `... | Nodes 200051 | QNodes 67982 | Leaves 41003 | ...`.
fn parse_node_line(line: &str) -> Option<RapfiNodes> {
    let field = |key: &str| {
        line.split('|')
            .find_map(|f| f.trim().strip_prefix(key))
            .and_then(|n| n.trim().parse::<u64>().ok())
    };
    Some(RapfiNodes {
        nodes: field("Nodes ")?,
        qnodes: field("QNodes ")?,
        leaves: field("Leaves "),
    })
}

/// Rapfi's value text: an integer, or `+M5` / `-M4` for mates in plies,
/// mapped onto our mate scale.
fn parse_value(s: &str) -> Option<Value> {
    if let Some(n) = s.strip_prefix("+M") {
        return n.parse::<u32>().ok().map(mate_in);
    }
    if let Some(n) = s.strip_prefix("-M") {
        return n.parse::<u32>().ok().map(mated_in);
    }
    s.parse::<Value>()
        .ok()
        .map(|v| v.clamp(-value::EVAL_MAX, value::EVAL_MAX))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rapfi_node_counts() {
        let old = "MESSAGE Speed 769K | Depth 20-27 | Eval 2162 | Node 200K | Nodes 200051 | QNodes 67982 | Time 260ms";
        let c = parse_node_line(old).unwrap();
        assert_eq!((c.nodes, c.qnodes, c.leaves), (200051, 67982, None));
        assert_eq!(c.split().0, 200051);
        let line = "MESSAGE Speed 769K | Depth 20-27 | Eval 2162 | Node 200K | Nodes 200051 | QNodes 67982 | Leaves 41003 | Time 260ms";
        let (nodes, split) = parse_node_line(line).unwrap().split();
        assert_eq!(nodes, 200051 - 41003);
        assert_eq!(split.tree, 200051 - 41003 - 67982);
        assert_eq!((split.quiescence, split.leaves), (67982, 41003));
        assert_eq!(parse_node_line("MESSAGE Depth 7-6 | Eval 1"), None);
    }

    #[test]
    fn parses_rapfi_depth_lines() {
        let line = "Depth 7-6 | Eval -139 | Time 2ms | H10 G12 G9 J12 I12";
        let r = parse_depth_line(line, true).unwrap();
        assert_eq!(r.depth, 7);
        assert_eq!(r.value, Some(-139));
        assert_eq!(r.best, Some("H6".parse().unwrap()));
        assert_eq!(r.pv.len(), 5);
        let ours = parse_depth_line(line, false).unwrap();
        assert_eq!(ours.best, Some("H10".parse().unwrap()));

        let r =
            parse_depth_line("[Pondering] Depth 12-20 | Eval +M5 | Time 1.2s | H8", true).unwrap();
        assert_eq!(r.value, Some(mate_in(5)));
        assert!(parse_depth_line("Speed 455K | Depth 7-6 | Eval -139", true).is_none());
        assert!(parse_depth_line("OptiTime 352ms | MaxTime 470ms", true).is_none());
    }

    #[test]
    fn rapfi_detail_blocks_are_root_moves_when_it_reads_several() {
        let lines = [
            "INFO PV 0",
            "INFO NUMPV 2",
            "INFO DEPTH 6",
            "INFO NODES 84",
            "INFO TOTALNODES 170",
            "INFO EVAL -57",
            "INFO BESTLINE 6,4 10,8 11,9",
            "INFO PV DONE",
            "INFO PV 1",
            "INFO DEPTH 6",
            "INFO NODES 83",
            "INFO EVAL 29995",
            "INFO BESTLINE 10,8 8,7",
            "INFO PV DONE",
            "MESSAGE Depth 6-13 | Eval -57 | Time 1ms | G5 K9",
            "6,4",
        ];
        let mut reader = Reader::new(true, true);
        let (moves, iterations, result) = read(&mut reader, &lines);
        assert_eq!(moves.len(), 2);
        assert_eq!(moves[0].point, Coord::parse("6,4").unwrap().to_point());
        assert_eq!(
            (moves[0].depth, moves[0].value, moves[0].nodes),
            (6, -57, 84)
        );
        assert_eq!(moves[1].value, mate_in(5));
        assert_eq!(iterations.len(), 1);
        let best = Coord::parse("6,4").unwrap().to_point();
        assert_eq!((iterations[0].best, iterations[0].nodes), (Some(best), 170));
        assert_eq!(result.unwrap().value, Some(-57));

        let (moves, _, _) = read(&mut Reader::default(), &lines);
        assert!(moves.is_empty());
    }

    #[test]
    fn katagomo_reports_are_root_moves_and_an_iteration() {
        let lines = [
            "MESSAGE KG MOVE 7,6 visits 91 winrate 0.25 prior 0.38 pv 7,6 9,6 8,5",
            "MESSAGE KG MOVE 8,7 visits 12 winrate 0.5 prior 0.38 pv 8,7",
            "MESSAGE KG ROOT visits 104 winrate 0.27",
            "7,6",
        ];
        let (moves, iterations, result) = read(&mut Reader::default(), &lines);
        assert_eq!(moves.len(), 2);
        assert_eq!((moves[0].nodes, moves[0].depth), (91, 3));
        assert_eq!(moves[0].split.tree, 91);
        assert_eq!(moves[0].value, value::from_win_rate(0.25));
        assert_eq!(moves[1].value, 0);
        let best = Coord::parse("7,6").unwrap().to_point();
        assert_eq!(iterations.len(), 1);
        assert_eq!(
            (
                iterations[0].best,
                iterations[0].nodes,
                iterations[0].pv.len()
            ),
            (Some(best), 104, 3)
        );
        let result = result.unwrap();
        assert_eq!((result.best, result.nodes), (Some(best.into()), 104));
        assert_eq!(result.value, Some(value::from_win_rate(0.27)));
    }

    #[test]
    fn qai_lines_are_passed_on_and_give_the_result() {
        let result = SearchResultDto {
            nodes: 77,
            ..SearchResultDto::bare(Coord::parse("7,7").unwrap().to_point())
        };
        let lines = [
            QaiMessage::RootMoves { moves: vec![] }.line(),
            QaiMessage::Iteration {
                result: result.clone(),
                elapsed_ms: 3,
            }
            .line(),
            QaiMessage::Result {
                result: result.clone(),
                elapsed_ms: 4,
            }
            .line(),
            "7,7".to_string(),
        ];
        let mut reader = Reader::default();
        let mut events = vec![];
        let mut got = None;
        for line in &lines {
            if let Some(r) = reader.line(line, &mut |p| events.extend(p.event())) {
                got = Some(r.unwrap());
            }
        }
        assert_eq!(
            events,
            [
                Event::RootMoves(vec![]),
                Event::Iteration(result.clone(), Some(3))
            ]
        );
        assert_eq!(got, Some(result));
    }

    /// Collects what a reader reports from `lines`, and its result.
    fn read(
        reader: &mut Reader,
        lines: &[&str],
    ) -> (Vec<RootMove>, Vec<SearchResult>, Option<SearchResultDto>) {
        let (mut moves, mut iterations) = (vec![], vec![]);
        let mut result = None;
        for line in lines {
            if let Some(r) = reader.line(line, &mut |p| match p {
                Progress::RootMove(m) => moves.push(*m),
                Progress::Iteration(r) => iterations.push(r.clone()),
                _ => {}
            }) {
                result = Some(r.unwrap());
            }
        }
        (moves, iterations, result)
    }
}
