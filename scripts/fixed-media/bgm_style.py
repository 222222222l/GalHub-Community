"""Construct the instrumental style shared by both YuE2 conditioning stages."""
import re

VOICE = re.compile(
    r"\b(?:vocals?|vocalists?|voices?|singers?|sing(?:s|ing)?|sung|lyrics?|choirs?|choral|"
    r"hums?|humming|chants?|chanting|rap(?:ping)?|spoken|narrat(?:ion|or)|a cappella)\b"
    r"|人[声聲]|[男女][声聲]|演唱|歌唱|吟唱|哼唱|合唱|[歌台][词詞]|念白|旁白|说唱|歌声|歌手|ボーカル|ヴォーカル|歌詞|歌って", re.I)
INSTRUMENT = re.compile(
    r"\b(?:piano|strings|violin|viola|cello|harp|flute|guitar|synth(?:esizer)?|bass|drums|percussion|"
    r"clarinet|oboe|saxophone|trumpet|horn|marimba|koto)\b|钢琴|小提琴|大提琴|弦乐|长笛|吉他|古筝|二胡|竖琴|琵琶|木管|打击乐", re.I)


def instrumental_style(description):
    # Lyric blocks and quoted dialogue belong to the story, never to the score.
    body = re.split(r"\[(?:lyrics?|verse|chorus|bridge|vocal)[^\]]*\]|(?:lyrics?|歌[词詞])\s*[:：]", description, maxsplit=1, flags=re.I)[0]
    body = re.sub(r'"[^"]*"|“[^”]*”|「[^」]*」|『[^』]*』', '', body)
    tags = []
    for part in re.split(r"[,;，；。\n]+", body):
        part = part.strip(" .")
        if not part or part.casefold() == "instrumental":
            continue
        # A mixed tag may still specify the instrument carrying the melody.
        tags.extend(INSTRUMENT.findall(part) if VOICE.search(part) else [part])
    arrangement = ", ".join(dict.fromkeys(tags)) or "gentle piano and strings"
    return ("Instrumental background score, " + arrangement +
            ", melody played entirely by instruments, no vocals, no singing, no choir, "
            "no spoken words, no humming, no lyrics.")
