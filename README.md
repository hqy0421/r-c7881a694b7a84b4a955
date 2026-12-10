# BundleRights · Paper Observatory

BundleRights is a local delivery desk for a fictional studio. It compiles an original exhibition into actual browser ES modules and copied illustrations, reconciles each required material with a synthetic distribution instrument, and issues a tar package only after a fresh audit. The recipient checks it against the current collection before restoring its files. The texts, illustrations and permission instruments are original synthetic demonstration material.

## Windows, local only

Node.js 22.12 or later. No npm dependencies or external services.

```powershell
npm ci
npm run build
npm test
npm run test:browser
npm start
```

Open the URL printed by `npm start` (normally http://127.0.0.1:4177). The browser probe starts a separate loopback service and a fresh Chrome profile automatically. On Windows, the default executable is `C:\Program Files\Google\Chrome\Application\chrome.exe`. For an alternative installed Chromium browser set `$env:BUNDLERIGHTS_BROWSER` to its executable path. The probe prints measured resource timings and can save the evidence to a chosen file with `npm run test:browser -- <filename.json>`.

## Try a real distribution

1. Open the courtyard for internal proof on 2026-12-08. Review the compiled files, materials and instruments. The Night Notes module is only loaded when its button is clicked in the studio preview, but the audit includes it and its copied moon illustration from the beginning.
2. Change the channel to Public release and audit. Both night materials are held. The download control is disabled.
3. In the all-entrance review, follow the Reading room. The public reading room can be issued on the same date. Download the distribution archive and choose the Receipt tab. Select the downloaded file and check it with the same selection. The recipient accepts the package.
4. Choose a different effective date or entrance and check the same archive in that selection. It will be held. Instruments can be inspected from the audit view.

The CLI uses the same business operations. From the repository root:

```powershell
node desk/cli.mjs audit --entry courtyard --channel proof --date 2026-12-08
node desk/cli.mjs audit --entry courtyard --channel public --date 2026-12-08
node desk/cli.mjs issue --entry reading-room --channel public --date 2026-12-08 --output reading.tar
node desk/cli.mjs inspect --entry reading-room --channel public --date 2026-12-08 --packet reading.tar
node desk/cli.mjs receive --entry reading-room --channel public --date 2026-12-08 --packet reading.tar --directory received/reading
```

Exit status 2 indicates an audit, issue or receipt on hold. The output of `receive` identifies the restored entry; serve its `site` directory using a local HTTP static server to open the ES modules. The studio preview has its own local HTTP endpoint at `/exhibit/entries/reading-room.html`. A preview is an internal copy of the collection and does not authorize distribution.

The compiler writes `.bundle/editions/<buildId>/edition.json` and `site/`. Commands accept `--collection <directory>` and `--storage <directory>`. By default they compile the sample collection and reuse the identical edition when one exists. Pass `--edition <directory>` with any audit, serve, issue, inspect or receive command to work with an already built edition. These commands re-read rights and original material without rebuilding that edition. The receipt writes to a new directory and the issue writes a new file. The `.bundle` directory, receipts and archives are generated locally.

## Collection format

`sample/collection.json` names the package directories, the default selection and an optional `quota`: the maximum number of original-text characters (Unicode code points, not bytes) one issued distribution package may present. `sample/exhibit.json` declares cards, entry pages, inline child cards and details (deferred children). A card paragraph is either a material id (the full text) or an excerpt declaration `{ "material", "from", "to" }` with a half-open code point range into that text. Text is embedded in module source while images are emitted as byte-identical copies. `sample/rights.json` identifies documents with exact SHA-256 digests and grants covering material revisions, allowed distribution channels, uses and inclusive dates.

## Excerpt accounting and the quota

An audit follows the entry's complete graph and accounts for the actual original text the pages present, not just the materials involved:

- Each embedded paragraph carries its `[from, to)` range into the compiled inputs, the audit report and the distribution slip.
- Excerpts of the same original are merged into union ranges. Two overlapping excerpts count the overlapping characters once; an excerpt reached through a shared card contributes nothing the second time.
- `quota.used` is the union length across every original in the selection. When a package declares a `quota` and the real excerpts exceed it, the audit holds with `excerpt-excess` (including the `limit`, `used` and `excess` detail) and the issue is blocked. Each excerpt can be individually legal while their combined union is over the ceiling.
- The distribution slip contains an `excerpts` ledger with the covered union ranges and every appearance (compiled file plus range), and `CREDITS.txt` prints the same provenance per appearance.
- A receipt re-derives the expected ranges from the current authority, then reads the paragraph literals physically present in the packaged card modules and confirms each presented slice equals the original text at the declared range. A page presenting text without provenance (`excerpt-undeclared`), a declared range the page does not present (`excerpt-missing`), a slice that differs from the original (`excerpt-differs`) or an over-quota union (`excerpt-excess`) holds the packet.

The build identity covers all compiled file declarations, sizes, digests and graph edges. An audit follows an entry's complete graph, checks actual file bytes, and assesses each original material. The compiler names and accounts for copied plates separately. Issued archives contain the exact selected closure, an attribution folio, the original instrument files and a structured distribution record. Receipt compares the declared contents with the actual archive and the current authorized selection. Archives use regular ustar members.

Key operations are `compileEdition`, `followEntry`, `assessRequest`, `distributionPlan`, `issuePacket` and `inspectPacket`. No external builds, systems or credentials are needed. The local application is designed for studio-authored collections and synthetic materials only.
