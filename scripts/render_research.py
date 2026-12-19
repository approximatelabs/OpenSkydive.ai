"""Refresh static registries, map counts, and the two machine-readable mirrors."""

import hashlib
import json
import re
from html import escape
from pathlib import Path

SITE = Path(__file__).resolve().parents[1] / "site"
RESEARCH = SITE / "research"
CATALOG = SITE / "for-ai"
FIELDS = {
    "datasets": {"modalities": "Modality", "dynamics": "Dynamics", "training_policy": "Training policy"},
    "environments": {"substrate": "Substrate", "time_model": "Time model", "verifier": "Verifier", "role": "Role"},
}
DESCRIPTIONS = {
    "datasets": "Static sources with modalities, scale, token calculations, SPDX licenses and training policy.",
    "environments": "Runnable tasks with substrates, clocks, verifiers and train or evaluation roles.",
}


def values(record, field):
    value = record[field]
    return value if isinstance(value, list) else [value]


def column(primary, secondary):
    return f'<b>{escape(primary)}</b><span>{escape(secondary)}</span>'


def raw_scale(scale):
    units = {"hours": "h", "video_hz": "fps", "size_gb": "GB", "size_tb": "TB", "size_mb": "MB",
             "full_release_gb": "GB full release"}
    parts = []
    for key, amount in scale.items():
        label = units.get(key, key.removeprefix("approx_").removeprefix("min_").replace("_", " "))
        if amount is None:
            parts.append(f"{label} unpublished")
        else:
            prefix = "~" if key.startswith("approx_") else "≥" if key.startswith("min_") else ""
            parts.append(f"{prefix}{amount:,} {label}")
    return " · ".join(parts)


def row(kind, record):
    source = record["source"]
    if not re.match(r"^(https://|/(?!/))", source):
        raise ValueError(f"Expected a public source for {record['id']}")
    attrs = " ".join(f'data-{k}="{escape("|".join(values(record, k)))}"' for k in FIELDS[kind])
    credit = record.get("org", record["scale"])
    arrow = "↗" if source.startswith("https:") else "→"
    name = f'<a href="{escape(source)}">{escape(record["name"])}&nbsp;{arrow}</a><span>{escape(credit)}</span>'
    if kind == "datasets":
        tokens = record["tokens"]
        if tokens["kind"] not in ("estimated", "measured"):
            raise ValueError(f"Missing token provenance for {record['id']}")
        count = f'{tokens["value"]:,} tokens'
        if tokens.get("scope"):
            count += " " + tokens["scope"]
        cells = [
            column(record["dynamics"], " · ".join(record["modalities"])),
            column(raw_scale(record["scale"]), f'{count} ({tokens["kind"]})'),
            column(record["training_policy"], record["license_spdx"]),
        ]
        extra = f'<span class="calculation">{escape(tokens["calculation"])}</span>'
        caution = record["training_policy"] != "Training OK"
    else:
        cells = [
            column(" · ".join(record["substrate"]), record["time_model"]),
            column(" · ".join(record["verifier"]), record["runtime"]),
            escape(record["role"]),
        ]
        extra = ""
        caution = record["role"] == "Eval holdout"
    status = "policy caution" if caution else "policy"
    return f'''        <article id="{escape(record['id'])}" {attrs}>
          <h2>{name}</h2>
          <div>{cells[0]}</div>
          <div>{cells[1]}{extra}</div>
          <div class="{status}">{cells[2]}</div>
          <p>{escape(record["note"])}</p>
        </article>'''


def registry(kind, records):
    if len(set(r["id"] for r in records)) != len(records):
        raise ValueError(f"Duplicate IDs in {kind}")
    controls = []
    for field, label in FIELDS[kind].items():
        options = dict.fromkeys(x for r in records for x in values(r, field))
        choices = "".join(f'<option>{escape(x)}</option>' for x in options)
        controls.append(f'          <label>{label}<select name="{field}"><option value="">All</option>{choices}</select></label>')
    headings = (["Dataset", "Format", "Scale &amp; input tokens", "Policy &amp; SPDX"] if kind == "datasets"
                else ["Environment", "Runtime", "Verifier &amp; cost", "Role"])
    return "\n".join([
        '      <form class="registry-filters" hidden>',
        *controls,
        '      </form>',
        '      <div class="registry-tools">',
        f'        <span role="status"><span id="matches">{len(records)}</span> {kind}</span>',
        '        <button type="button" hidden>Reset filters</button>',
        f'        <a href="/research/{kind}.json" download>{kind}.json ↓</a>',
        '      </div>',
        '      <p class="no-results" hidden>No matches. Change a filter or reset to see all entries.</p>',
        '      <div class="registry-labels" aria-hidden="true">' + "".join(f"<b>{h}</b>" for h in headings) + '</div>',
        *[row(kind, record) for record in records],
    ])


def replace_block(html, name, content):
    start, end = f"<!-- {name}:start -->", f"<!-- {name}:end -->"
    before, tail = html.split(start)
    _, after = tail.split(end)
    return before + start + "\n" + content + "\n" + end + after


def render():
    index = json.loads((CATALOG / "index.json").read_text())
    files = {file["path"]: file for file in index["files"]}
    rows, outputs, counts = [], {}, {}
    for kind in FIELDS:
        data = (RESEARCH / f"{kind}.json").read_bytes()
        records = json.loads(data)[kind]
        counts[kind] = index["counts"]["research_" + kind] = len(records)
        page = RESEARCH / "data" / kind / "index.html"
        page_url = "/" + page.parent.relative_to(SITE).as_posix() + "/"
        outputs[page] = replace_block(page.read_text(), "registry", registry(kind, records)).encode()
        path = f"/for-ai/research/{kind}.json"
        outputs[SITE / path[1:]] = data
        description = DESCRIPTIONS[kind]
        files[path] = dict(path=path, url="https://openskydive.ai" + path, media_type="application/json",
                           bytes=len(data), sha256=hashlib.sha256(data).hexdigest(), description=description)
        rows.append(f'''          <tr role="row">
            <th role="rowheader" scope="row"><a href="{path}"><code>{path}</code></a></th>
            <td role="cell" data-label="Type">application/json</td>
            <td role="cell" data-label="Size">{len(data)/1024:.1f}&nbsp;KB</td>
            <td role="cell" data-label="Description"><a href="{page_url}">{kind.title()}</a>. {description}</td>
          </tr>''')
    index["files"] = list(files.values())
    outputs[CATALOG / "index.json"] = (json.dumps(index, indent=2, ensure_ascii=False) + "\n").encode()
    catalog = CATALOG / "index.html"
    html = replace_block(catalog.read_text(), "research-files", "\n".join(rows))
    outputs[catalog] = re.sub(r"\d+ raw artifacts", f"{len(files)} raw artifacts", html).encode()
    hub = RESEARCH / "index.html"
    html = hub.read_text()
    for kind in ("architecture", "recipes"):
        counts[kind] = (RESEARCH / kind / "index.html").read_text().count('data-chapter')
    for kind, count in counts.items():
        html, matches = re.subn(f'data-count="{kind}">[0-9]+', f'data-count="{kind}">{count}', html)
        if not count or matches != 1:
            raise ValueError(f"Check research map counts for {kind}")
    outputs[hub] = html.encode()
    return outputs


if __name__ == "__main__":
    for path, data in render().items():
        path.parent.mkdir(exist_ok=True)
        path.write_bytes(data)
