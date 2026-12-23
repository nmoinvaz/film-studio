# film-studio

This repo is a toolkit of scripts for making films. The films themselves live in their own folders under
`~/Source/pixel-films`.

## Reusable scripts

The goal of every change here is a reusable script that other film projects can use.

* Write each feature in general form, with its film-specific values passed in as parameters.
* Keep a film's song, story, characters and timings in that film's folder, not in this repo.
* Extend an existing module before adding a new one that overlaps it.
* Add new modules and CLI commands to the layout in `README.md`.
* Films in `~/Source/pixel-films` load these modules directly. Keep existing defaults stable, and put new
  behaviour behind an option so finished films render the same.
* A new movement module gets its own `check`, a case in `js/movecheck.js` and a study film in
  `examples/movement/`.

## Contributing back

Making a film shows what the toolkit lacks. Bring back whatever would make the next film easier to create.

* Look for a bug in a module, a missing option, a slow step, a step repeated by hand, or a check that would have caught
  a fault sooner.
* Fix it here in the same session. A workaround in the film's folder helps only that film.
* When a helper written for one film would serve others, move it here in general form and load it from the film.
* Add a lesson about method, rather than code, to `.claude/skills/music-video/SKILL.md`.
* Test the change on the film that prompted it before contributing it.
* Keep each commit or pull request to one improvement.
* With push access, commit to `main`. Without it, open a pull request from a fork.

## Checking

* Run only the checks that cover the change, such as `node js/movecheck.js walk` for a movement module.
* Run Python tools with `.venv/bin/python`.
* Subagents render with `pix sheet --zoom 0.5` and crops, within a render budget, not full sheets.

## Studies

* Save every study made for review, such as a look sheet, a frame, a crop or a clip, in a `review` folder under the
  folder of the project it is for. That is the film's or the game's own folder, or this repo for a study of the toolkit.
* A study rendered into the scratchpad or any other temporary folder is copied to the `review` folder before it is
  spoken of. Do not leave a study only in a temporary folder.

## Committing

* When you are done changing the scripts, commit the changes.
* Use conventional commit titles, `type: verb ...`, for commits and pull requests. Start with a lowercase verb and stay
  within 72 characters, as in `feat: add clouds.js and let warp.js spare a figure`.
* Use `feat` for a new module, option or look, `fix` for a bug, `perf` for the same output made faster, `docs` for
  documentation, and `refactor`, `test`, `build`, `ci` or `chore` for the rest.
* Always commit straight to `main`, and never create a branch in this repo. A pull request comes from a fork.
* Other sessions may be editing and committing at the same time. Commit only the files this session changed, and
  never stash, reset, check out or `git add` in the working tree to make a commit.
* Build the commit on a temporary index instead. Hash the files with `git hash-object -w`, read HEAD into a
  temporary `GIT_INDEX_FILE`, add the blobs, then run `git write-tree` and `git commit-tree -S`.
* Move `main` with `git update-ref refs/heads/main <new> <old>`, which fails if another session committed first.
  Then point the real index at the new blobs for those paths, so `git status` stays clean.
* `.claude/commit.sh message.txt path[=source] ...` does all of that in one step. When another session has uncommitted
  changes in a file you also changed, such as `README.md`, give `path=source` with a copy of HEAD's version that has
  only your own edit.
