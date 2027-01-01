# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.19](https://github.com/renju-note/renju-note-v2/compare/v0.1.18...v0.1.19) - 2027-01-01

### Added

- tell the playbook's unproven moves apart on the board ([#104](https://github.com/renju-note/renju-note-v2/pull/104))
- add a Playbook tab with the winning lines of four openings ([#101](https://github.com/renju-note/renju-note-v2/pull/101))

### Other

- Use engine 0.3.6 ([#103](https://github.com/renju-note/renju-note-v2/pull/103))

## [0.1.18](https://github.com/renju-note/renju-note-v2/compare/v0.1.17...v0.1.18) - 2026-12-29

### Other

- Show the chosen overlay's icon on the Engine tab's menu button ([#99](https://github.com/renju-note/renju-note-v2/pull/99))

## [0.1.17](https://github.com/renju-note/renju-note-v2/compare/v0.1.16...v0.1.17) - 2026-12-27

### Other

- Use engine 0.3.5 ([#95](https://github.com/renju-note/renju-note-v2/pull/95))
- Add a Segments overlay to the Engine tab ([#94](https://github.com/renju-note/renju-note-v2/pull/94))
- Add a Threads switch beside Multi PV, off by default ([#93](https://github.com/renju-note/renju-note-v2/pull/93))
- Use engine 0.3.4 ([#92](https://github.com/renju-note/renju-note-v2/pull/92))
- Search with several threads in the browser ([#87](https://github.com/renju-note/renju-note-v2/pull/87))
- Open links with moves in the fragment, as Gomocalc does ([#91](https://github.com/renju-note/renju-note-v2/pull/91))
- Use engine 0.3.3 ([#90](https://github.com/renju-note/renju-note-v2/pull/90))
- Show the only move against a three on the board and in the table ([#89](https://github.com/renju-note/renju-note-v2/pull/89))
- Drop the 30s time control preset ([#88](https://github.com/renju-note/renju-note-v2/pull/88))
- update GitHub Actions and lock them with actions.lock ([#86](https://github.com/renju-note/renju-note-v2/pull/86))

## [0.1.16](https://github.com/renju-note/renju-note-v2/compare/v0.1.15...v0.1.16) - 2026-12-24

### Other

- Rearrange the engine and mate cards of the Notebook tab ([#84](https://github.com/renju-note/renju-note-v2/pull/84))
- Decide on the build scripts of Firebase's dependencies ([#83](https://github.com/renju-note/renju-note-v2/pull/83))
- Tidy the top of the Notebook tab ([#82](https://github.com/renju-note/renju-note-v2/pull/82))
- Use the outline style for the toolbar's main buttons ([#81](https://github.com/renju-note/renju-note-v2/pull/81))
- Go to the other tabs through the Notebook tab in portrait ([#80](https://github.com/renju-note/renju-note-v2/pull/80))

## [0.1.15](https://github.com/renju-note/renju-note-v2/compare/v0.1.14...v0.1.15) - 2026-12-24

### Other

- Fix the release PR by restoring the release unit's package name ([#78](https://github.com/renju-note/renju-note-v2/pull/78))
- Count the web build's visits with Firebase Analytics ([#77](https://github.com/renju-note/renju-note-v2/pull/77))
- Use engine 0.3.2 ([#76](https://github.com/renju-note/renju-note-v2/pull/76))
- Make the app consistent and split it into smaller modules ([#75](https://github.com/renju-note/renju-note-v2/pull/75))
- Fit the app to touch and narrow screens ([#74](https://github.com/renju-note/renju-note-v2/pull/74))
- Align the search summaries across tabs and link to RenjuNet's database ([#73](https://github.com/renju-note/renju-note-v2/pull/73))
- Add a database's game to the notebook as a variation, and tidy the Database tables ([#72](https://github.com/renju-note/renju-note-v2/pull/72))
- Tidy the Notebook tab and open the other tabs from it ([#71](https://github.com/renju-note/renju-note-v2/pull/71))
- Give each tab its own controls and keep the engine on while navigating ([#70](https://github.com/renju-note/renju-note-v2/pull/70))
- Keep variations in the Notebook tab ([#69](https://github.com/renju-note/renju-note-v2/pull/69))
- Use engine 0.3.1 ([#68](https://github.com/renju-note/renju-note-v2/pull/68))
- update quintet to v1.0.0 ([#67](https://github.com/renju-note/renju-note-v2/pull/67))
- Save comments, engine results and mates in notebook files ([#66](https://github.com/renju-note/renju-note-v2/pull/66))
- Add a Multi PV switch to the Engine tab, off by default ([#65](https://github.com/renju-note/renju-note-v2/pull/65))
- Improve TabMenu responsiveness and update tab icons ([#64](https://github.com/renju-note/renju-note-v2/pull/64))
- Fix and refactor the engine's and the Database tab's code ([#63](https://github.com/renju-note/renju-note-v2/pull/63))
- Choose the Mate tab's attacker and add stones to its position ([#62](https://github.com/renju-note/renju-note-v2/pull/62))
- Add a Players tab to the Database tab and rename Stats to Moves ([#61](https://github.com/renju-note/renju-note-v2/pull/61))
- Stop the engine and the mate solver when their tab is left ([#60](https://github.com/renju-note/renju-note-v2/pull/60))
- Refactor Mate and Analysis summaries to single-line layout ([#59](https://github.com/renju-note/renju-note-v2/pull/59))
- Save the animation as a GIF again, on a flat board ([#58](https://github.com/renju-note/renju-note-v2/pull/58))
- Save an animation of the moves as an animated WebP ([#57](https://github.com/renju-note/renju-note-v2/pull/57))
- Rework the layout of the board, toolbar and tabs ([#56](https://github.com/renju-note/renju-note-v2/pull/56))
- Replace Session tab with Notebook: game file and move history ([#55](https://github.com/renju-note/renju-note-v2/pull/55))
- Search the database with a tags input in the Database tab ([#54](https://github.com/renju-note/renju-note-v2/pull/54))
- Replace the app icon with an open notebook on Kaya ([#53](https://github.com/renju-note/renju-note-v2/pull/53))
- Show database games in their own orientation ([#52](https://github.com/renju-note/renju-note-v2/pull/52))
- Deploy to Firebase Hosting with Workload Identity Federation ([#51](https://github.com/renju-note/renju-note-v2/pull/51))
- Publish as Renju Note at v2.renju-note.com ([#50](https://github.com/renju-note/renju-note-v2/pull/50))

## [0.1.14](https://github.com/renju-note/quintet-ai-gui/compare/v0.1.13...v0.1.14) - 2026-12-17

### Other

- Show a game found on the board before opening it ([#48](https://github.com/renju-note/quintet-ai-gui/pull/48))
- Put Search in the toolbar's center in the Database tab, with Reset ([#47](https://github.com/renju-note/quintet-ai-gui/pull/47))
- Show the Database tab's conditions and results by icons ([#46](https://github.com/renju-note/quintet-ai-gui/pull/46))
- Move the Database tab's controls to the toolbar and split its results into tabs ([#45](https://github.com/renju-note/quintet-ai-gui/pull/45))
- Bring together next moves the position's symmetries make the same ([#44](https://github.com/renju-note/quintet-ai-gui/pull/44))
- Draw the database's next moves as pies of their results ([#43](https://github.com/renju-note/quintet-ai-gui/pull/43))
- Open the last games database again at the next start ([#42](https://github.com/renju-note/quintet-ai-gui/pull/42))
- Add a Database tab that searches a RIF games database ([#41](https://github.com/renju-note/quintet-ai-gui/pull/41))

## [0.1.13](https://github.com/renju-note/quintet-ai-gui/compare/v0.1.12...v0.1.13) - 2026-12-09

### Other

- Redesign Mate tab UI: split layout with parameters dialog ([#39](https://github.com/renju-note/quintet-ai-gui/pull/39))
- Implement Mate mode for interactive mate line exploration ([#38](https://github.com/renju-note/quintet-ai-gui/pull/38))
- Allow unseparated and lowercase move notation in records ([#37](https://github.com/renju-note/quintet-ai-gui/pull/37))
- update Cargo.lock dependencies

## [0.1.12](https://github.com/renju-note/quintet-ai-gui/compare/v0.1.11...v0.1.12) - 2026-12-08

### Other

- Leave space below the status bar in the installed iOS app ([#35](https://github.com/renju-note/quintet-ai-gui/pull/35))

## [0.1.11](https://github.com/renju-note/quintet-ai-gui/compare/v0.1.10...v0.1.11) - 2026-12-08

### Other

- Use the black-translucent status bar on iOS ([#33](https://github.com/renju-note/quintet-ai-gui/pull/33))

## [0.1.10](https://github.com/renju-note/quintet-ai-gui/compare/v0.1.9...v0.1.10) - 2026-12-08

### Other

- Update quintet to v0.13.2 ([#31](https://github.com/renju-note/quintet-ai-gui/pull/31))
- Keep the board fixed in portrait and scroll only the tabs ([#30](https://github.com/renju-note/quintet-ai-gui/pull/30))
- update Cargo.lock dependencies

## [0.1.9](https://github.com/renju-note/quintet-ai-gui/compare/v0.1.8...v0.1.9) - 2026-12-08

### Other

- Make the web build an installable PWA ([#28](https://github.com/renju-note/quintet-ai-gui/pull/28))
- Center the web app on a grey backdrop when the viewport is larger ([#27](https://github.com/renju-note/quintet-ai-gui/pull/27))

## [0.1.8](https://github.com/renju-note/quintet-ai-gui/compare/v0.1.7...v0.1.8) - 2026-12-07

### Other

- Add q. Kaya app icon, favicons, and board color selector ([#25](https://github.com/renju-note/quintet-ai-gui/pull/25))
- Update quintet to v0.13.1 ([#23](https://github.com/renju-note/quintet-ai-gui/pull/23))
- Move settings to a modal dialog, add responsive layout ([#24](https://github.com/renju-note/quintet-ai-gui/pull/24))
- Refactor board controls UI and add file/screenshot operations ([#22](https://github.com/renju-note/quintet-ai-gui/pull/22))

## [0.1.7](https://github.com/renju-note/quintet-ai-gui/compare/v0.1.6...v0.1.7) - 2026-12-06

### Other

- Solve from the board controls in the Mate tab ([#20](https://github.com/renju-note/quintet-ai-gui/pull/20))
- Show the four block and mated moves in the eval overlay ([#19](https://github.com/renju-note/quintet-ai-gui/pull/19))
- Let each platform's release proceed when another fails ([#18](https://github.com/renju-note/quintet-ai-gui/pull/18))

## [0.1.6](https://github.com/renju-note/quintet-ai-gui/compare/v0.1.5...v0.1.6) - 2026-12-06

### Other

- Add shortest mate option and visualize mate finish segments ([#16](https://github.com/renju-note/quintet-ai-gui/pull/16))
- Hold moves in Auto mode when player has no time limit ([#15](https://github.com/renju-note/quintet-ai-gui/pull/15))
- Replace engine side toggles with an Auto / Play / Stop toolbar ([#14](https://github.com/renju-note/quintet-ai-gui/pull/14))
- Reuse the chosen external engine when switching back from Default ([#13](https://github.com/renju-note/quintet-ai-gui/pull/13))
- Use engine 0.3.0 ([#12](https://github.com/renju-note/quintet-ai-gui/pull/12))

## [0.1.5](https://github.com/renju-note/quintet-ai-gui/compare/v0.1.4...v0.1.5)

### Other

- Release with release-plz
- Use engine 0.2.0 ([#10](https://github.com/renju-note/quintet-ai-gui/pull/10))
