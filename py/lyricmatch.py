#!/usr/bin/env python3
"""lyricmatch: where in a song the words fit a film's idea, by time and bar, without ever printing the words.

    uv run --with mlx-whisper py/lyricmatch.py song/lyrics.json --transcribe song/stems/htdemucs_6s/song/vocals.wav
    uv run --with sentence-transformers py/lyricmatch.py song/lyrics.json --songmap song/songmap.json --bars 17 \\
        --idea "eyeing=I keep watching you out of the corner of my eye|I've had my eye on you for a long time" \\
        --idea "wanting=I want that one and I've been waiting for it"
    uv run --with sentence-transformers py/lyricmatch.py song/lyrics.json --songmap song/songmap.json --gist

lyrics.json is a Whisper transcription of the vocal stem with word timestamps, a list of segments. --transcribe
writes it and prints only each line's times. Each --idea is a name and one or more paraphrases of the film's idea in
your own words, split by |. Every sung line, alone and joined to its neighbour, is scored against each paraphrase
with a sentence embedding, and the best score kept: 0.5 and over is a line about the same thing. With --bars it
lists the best windows of that many bars. --gist names what each line is about, from a list of plain paraphrases
(the ones below, or one a line in a file), so a passage can be read without reading its words.

Nothing here prints a lyric. Only times, bars, scores and the paraphrases given to it come out, so the output is safe
to read, to reason about and to show.
"""
import argparse
import json
import statistics

# what a pop song's lines tend to say, in plain words, for --gist
GISTS = [
    "I have been waiting for you for a long time", "I have been watching you for a while", "you noticed me looking at you",
    "I heard about you from other people", "I know what you want", "I am ready now", "tell me what you want me to do",
    "there is nobody here but the two of us", "I kept it a secret", "I want to show you what I can do", "I am shy and nervous",
    "you look so good", "I can't get you out of my mind", "let's take it slow", "come over here to me", "I am not easy to get",
    "I don't usually do this", "you have been asking for this for a long time", "don't tell anyone", "I like the way you move",
    "I will give you what you have been waiting for", "it is finally time", "people say things about me", "I have been thinking about it",
    "dance with me", "I see you looking at me", "you have been patient", "I was busy with other things", "you are the one I want",
    "it will be worth the wait", "I can see it in your eyes", "you keep trying to get my attention", "I was playing hard to get",
    "I miss you", "I am leaving", "I am sorry", "you hurt me", "I am free now", "we were happy once", "I am lost without you",
    "nothing can stop me", "this is where I come from", "let's go out tonight", "I am tired of working", "wordless singing, oh and yeah",
]


def transcribe(wav, out, model, language):
    import mlx_whisper
    r = mlx_whisper.transcribe(wav, path_or_hf_repo=model, language=language, word_timestamps=True,
                               condition_on_previous_text=False, temperature=0)
    json.dump(r["segments"], open(out, "w"), indent=1)
    for s in r["segments"]:
        print(f"{s['start']:7.2f}-{s['end']:7.2f}  {len(s.get('words', []))} words")
    print(f"{out}: {len(r['segments'])} lines")


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("lyrics", help="Whisper segments with word timestamps, as JSON")
    ap.add_argument("--transcribe", metavar="VOCALS", help="write lyrics from this vocal stem with mlx_whisper, and stop")
    ap.add_argument("--language", default="en")
    ap.add_argument("--whisper", default="mlx-community/whisper-large-v3-turbo")
    ap.add_argument("--idea", action="append", default=[], help="name=paraphrase|paraphrase, in your own words; repeat for more")
    ap.add_argument("--gist", nargs="?", const="", help="name what each line is about, from the built-in paraphrases or a file of them")
    ap.add_argument("--songmap", help="py/songmap.py output, to give bars as well as seconds")
    ap.add_argument("--bars", type=int, help="list the best windows of this many bars")
    ap.add_argument("--top", type=int, default=8)
    ap.add_argument("--model", default="sentence-transformers/all-mpnet-base-v2")
    ap.add_argument("--out", help="write the scores as JSON")
    a = ap.parse_args()
    if a.transcribe:
        return transcribe(a.transcribe, a.lyrics, a.whisper, a.language)
    if not a.idea and a.gist is None:
        ap.error("give --idea, --gist or --transcribe")

    d = json.load(open(a.lyrics))
    segs = [s for s in (d["segments"] if isinstance(d, dict) else d) if s.get("text", "").strip()]
    off, bar = 0.0, None
    if a.songmap:
        m = json.load(open(a.songmap))
        off, bar = m.get("offset", 0.0), m.get("bar") or 240 / m["bpm"]
    where = lambda t: f"{t:7.2f}" + (f"  bar {(t - off) / bar:6.2f}" if bar else "")

    from sentence_transformers import SentenceTransformer
    st = SentenceTransformer(a.model)
    lines = [s["text"].strip() for s in segs]
    # each line alone and with the next, so a thought split over two lines still matches
    pairs = [lines[i] + " " + lines[i + 1] for i in range(len(lines) - 1)]
    E = st.encode(lines + pairs, normalize_embeddings=True)
    n = len(lines)

    def scores(paraphrases):
        S = (E @ st.encode(paraphrases, normalize_embeddings=True).T)
        return [S[[i] + ([n + i] if i < n - 1 else []) + ([n + i - 1] if i else [])].max(axis=0) for i in range(n)]

    if a.gist is not None:
        gists = [g.strip() for g in open(a.gist) if g.strip()] if a.gist else GISTS
        for s, row in zip(segs, scores(gists)):
            top = sorted(range(len(gists)), key=lambda j: -row[j])[:3]
            print(f"{where(s['start'])}  " + " | ".join(f"{gists[j]} ({row[j]:.2f})" for j in top))
        if not a.idea:
            return

    ideas = [(i.split("=", 1)[0].strip(), [p.strip() for p in i.split("=", 1)[1].split("|") if p.strip()]) for i in a.idea]
    table = {name: [float(r.max()) for r in scores(ps)] for name, ps in ideas}
    print(("   start" + ("    bar    " if bar else "") + "     end  ") + "  ".join(f"{name:>8.8}" for name, _ in ideas))
    for k, s in enumerate(segs):
        print(f"{where(s['start'])} {s['end']:7.2f}  " + "  ".join(f"{table[name][k]:8.2f}" for name, _ in ideas))
    if a.bars and bar:
        # a line counts by how far it stands above the song's usual line, for each idea
        med = {name: statistics.median(v) for name, v in table.items()}
        worth = [sum(max(0.0, table[name][k] - med[name]) for name, _ in ideas) for k in range(n)]
        at = [int((s["start"] - off) // bar) for s in segs]
        last = max(at) + 1
        wins = sorted(((sum(w for w, b in zip(worth, at) if s0 <= b < s0 + a.bars), s0) for s0 in range(max(0, min(at) - a.bars + 1), last)), reverse=True)
        print(f"\nbest {a.bars}-bar windows (bars, start, score):")
        for v, s0 in wins[:a.top]:
            print(f"  {s0:4d}-{s0 + a.bars:<4d} {off + s0 * bar:7.2f} s  {v:.2f}")
    if a.out:
        json.dump([dict(start=s["start"], end=s["end"], **{name: table[name][k] for name, _ in ideas}) for k, s in enumerate(segs)], open(a.out, "w"), indent=1)


if __name__ == "__main__":
    main()
