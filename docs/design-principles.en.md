# Design principles

[日本語](design-principles.ja.md)

These principles guide what Renju Note does and how its screen is laid out. Come back to them when it is unclear where a feature belongs or how to arrange it. When a change does not fit them, revise this document first instead of adding a silent exception.

Always update the English and Japanese versions together, and keep their content the same.

## 1. How the app is organised

### The Notebook is the base

The Notebook holds a game's moves and variations and, for each position, comments and analysis results. It is the centre of the app. Every other feature does one of these:

- analyses a position in the Notebook;
- looks up other information based on a position;
- adds information to the Notebook.

If a feature does none of them, reconsider whether it is needed before adding it.

### What each tab is for

| Tab | What it handles |
| --- | --- |
| Notebook | The game's moves, variations, comments and the analysis results kept |
| Playbook | Opening theory (joseki) that contains the position |
| Engine | Analysis of the position |
| Mate | Mates from the position. Stones can be added to the position temporarily |
| Database | Real games that contain the position. It can also search by other information and show related statistics |

- There are these five tabs. A new feature goes inside one of them first.
- The information a feature handles decides its tab, not the occasion on which it is used. For example, a feature that uses the engine's evaluation goes in Engine.

### All tabs share one position

- Every tab works on the same position, the one on the board. Switching tabs does not change it.
- When the board moves forward or back, the tab shown follows to that position.
- State that is temporary to a tab does not change the Notebook's moves, and is off the board once the tab is left. Examples are the stones added and the mate being walked in Mate, and the preview of a game found in Database.

### What is found stays in the Notebook

- A move played on the board goes into the Notebook from any tab. One that differs from the existing moves becomes a variation.
- The engine's results and the mates found are kept with their position automatically.
- Taking in a whole sequence of moves, such as a game from Database, happens only when the user chooses it.

## 2. How the screen is organised

The screen is divided into the board, the toolbar's upper row, the toolbar's lower row, the tab bar and the content of each tab.

```text
+---------------------------+---------------------------+
|                           | tab bar                   |
|                           +---------------------------+
|           board           | tab toolbar               |
|                           | status line               |
|                           | details                   |
+---------------------------+                           |
| toolbar, upper row        |                           |
| toolbar, lower row        |                           |
+---------------------------+---------------------------+
```

In portrait, the board and the toolbar are at the top and the tab's content is below them. The tab bar is hidden: the buttons in the Notebook's lower row lead to the other tabs, and Back, at the left of the lower row, returns.

### Toolbar, upper row: common controls

This row is mainly for controls common to all tabs. The arrows that walk the moves are in the middle, the display settings (Options) at the left, and exporting the board or the moves and the like (Actions) at the right.

### Toolbar, lower row: the tab's own controls

| Place | What goes there |
| --- | --- |
| Middle | Of the tab's features that operate the board, the one used most often |
| Right | Secondary features, such as switching what the board shows |
| Left | In portrait, the button back to the Notebook. Otherwise empty |

The buttons at present:

| Tab | Middle | Right |
| --- | --- | --- |
| Notebook | Open the other tabs | None |
| Playbook | The next step along the book (Winning, Hardest and so on) | Show the book's moves |
| Engine | Start; Play and Stop while running | Choose the analysis drawn on the board |
| Mate | Solve; Stop while running, Clear while a mate is shown | Add stones; while a mate is shown, choose how to show it |
| Database | Top move; Replace and Add as variation while a game is previewed | Show the next moves |

- The middle of the Notebook's row is an exception: it does not operate the board, but leads to the other tabs to examine the position there.
- The middle buttons replace one another as the state changes, rather than growing in number. Keep their width and place as steady as possible.

### Inside a tab: full-width parts, from top to bottom

1. **Tab toolbar**: the tab's subject, conditions and settings, in one row. Detailed conditions are normally folded, and open right under this row.
2. **Status line**: the tab's answer for the current position, in one line. The conclusion is at the left, and supporting figures such as time and counts at the right.
3. **Details**: tables of candidate moves or games, move sequences and so on.

A part with nothing to show may be left out, but the order stays. For example, Playbook has no settings and so no tab toolbar, and Notebook has no status line.

## 3. Interaction and display

### See it and do it on the board

- Show information about moves and positions on the board, not only in a table.
- Keep tables and the board linked: hovering a move in a table marks its point on the board. In tables for choosing the next move, as in Playbook and Database, choosing a move plays it.
- Draw only the shown tab's information over the board, and let the user turn it off.

### The same thing looks the same

- Use the same word, icon, colour and number format for the same concept in every tab.
- Keep the meaning of the accent colours. Purple is for a toggle that is on, settings changed from their defaults, and walking a mate. Red is for stopping and ending. Green is for Play, which plays the engine's move.
- Where a short label is not enough, explain in a tooltip rather than filling the screen with text.

### Say how certain it is

- Do not let proven results, the engine's judgement and statistics of real games be confused. Playbook keeps "Proven win" and "Looks winning" apart.
- Tell "none" from "unknown". Having no mate and running out of the search budget are different answers.
- Explain what a metric of our own counts.

### Nothing keeps running out of sight

A search runs only in the tab that shows its results, and stops when the tab is left. Anything running can be stopped at any time.

### Never lose the user's records

- Ask before discarding a Notebook that has not been saved.
- Let the user undo the deletion of moves.
- Keep old Notebook files readable, and write back properties the app does not know instead of dropping them.

### Any screen size, any input

- Offer the same features in landscape and portrait, with a mouse and by touch.
- Keep the board and the toolbar always visible; only the inside of a tab scrolls.
- Do not make any operation depend on hovering.

## 4. Choosing features

- **The main users are dan-level players and above.** Judge a feature by whether it helps them review games, practise mates, study openings, or prepare for games and tournaments. Put dense, accurate information before explaining the basics of Renju.
- **Automating what can be done by hand is not enough.** Add what is clearly more convenient than combining the existing features.
- **Everything stays on the user's device.** Notebook and Database files are handled only there and never sent elsewhere. The main features work without a network.
- **Keep the desktop and browser versions alike.** They differ only where the environment forces it, such as running external engines.
