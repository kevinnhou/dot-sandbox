[dot](README.md) / 06

# Covers

Every dot has a face. Writing a sentence is enough to get one. A chosen picture is a way of remembering a particular piece, especially when a familiar silhouette is easier to recognise than a title.

## 1. What the author experiences

Open Cover from a new piece or an existing dot. Drop a photograph, choose a local file or import a public image address through the local tool. See the crop immediately. A contact sheet compares treatments on the same tilted face used in the actual reader.

Choose the face that still reads at the smallest size. Try a suggested second ink, sample another colour or paste a hex value. Compare against nearby stacks, then confirm. A change summary says what will be kept, how many bytes it costs in the repository and what each reader will receive. Cancelling at any point leaves the existing asset, writing and index alone.

The main controls are crop, focus, light/dark balance, treatment, monochrome or accent. An expanded panel can expose quality, contrast, inversion and source credit. Defaults should be good enough to accept in one action. Show exactly which settings are baked into the stored image and which can be changed later.

### A useful contact sheet

| Treatment | Visual intent | What to check |
| --- | --- | --- |
| `dither-8` | Fine ordered pattern, the default | Soft sky gradients and small highlights |
| `dither-4` | Stronger graphic texture | Faces, architecture and repetitive windows |
| `halftone` | Printed dots and mid-tones | Whether dark areas collapse at small sizes |
| `hatching` | Angled engraved lines | Whether it competes with the side of the stack |
| `threshold` | A solid silhouette | Whether the subject retains its outline |

Compare each in one ink and two, always on the actual face. Preview nominal side lengths 34, 106 and 116 CSS pixels and a high-density variant. Label the **effective** treatment. A halftone request below 84 pixels uses `dither-8` as the first proposed fallback. Show that substitution before committing. Offer a flat crop for editing only. A reader sees the face in context.

Paper Shaders is the visual reference for exploring the look. A live shader may help in the editor. Use the deterministic output renderer for the final contact sheet and saved preview. The public page should need only a small precomputed image. Test fidelity before deciding whether to use a library implementation or a custom ordered pattern. Library choice must not become part of a dot's identity.

## 2. What gets stored

**C01 · Pairing.** A photographic cover consists of `cover.webp` at the bundle root plus a `cover` mapping. Both must exist together. If importing the first asset, convert the file to a bundle atomically. If removing the last asset, return to the single-file shape. Removing a cover preserves all other assets and the ID.

```yaml
cover:
  renderer: 1
  look: dither-8
  accent: "#ad5938"
  from: "https://example.org/photographs/jetty"
```

**C02 · Schema.** `renderer` is the integer 1. `look` is one of the five values above. Optional `accent` is a literal `#` and six lowercase hexadecimal digits. Its absence means one ink. Optional `from` is a public credit URL under D20. Omit both keys when absent. No filesystem paths, signed download parameters or opaque tokens. The credit may point to the creator's page, distinct from the downloaded resource. No other keys. No image address in place of the file. A credited image still needs appropriate publication rights.

**C03 · Source.** Store one small, orientation-correct, square, opaque, still WebP in sRGB with no embedded author, location, thumbnail, EXIF or XMP metadata. Initial default 160 × 160, quality 80, colour retained. Format bounds 116–256 pixels each side and at most 16,384 bytes, inclusive. Decode fully and check the actual payload, dimensions, frame count and metadata. An extension check is insufficient. Target 2–5 KiB for ordinary photographs. If the default exceeds the target offer lower quality, a smaller allowed size or greyscale and show the exact comparison. Above the format limit block the commit.

Colour retention lets someone revisit the accent later. A discarded crop, colour channels removed by a greyscale choice, inverted source or reduced detail cannot be recovered without the original. Explain this before save. Importing is an authoring operation. No build, replay or public page fetches an external source.

**C04 · Original.** Read an import into a private bounded temporary area outside the repository. Never stage the original, insert it into Git's object store, copy its absolute path into a message or log credentials. Reject oversized inputs before expensive work. Start with a 25 MiB byte limit, 40 megapixel decode limit, a bounded timeout and single-frame JPEG, PNG or WebP. Reject unsupported or malformed data and animation. Discard temporary data on cancellation and report failed cleanup privately. The tiny stored source is still public. Show it alongside what the reader sees.

**C05 · Change.** A change to bytes or settings is an authored revision. It gets a full diff of settings and asset information. With no other change it updates the face, produces a history mark and leaves stack thickness and assumption baselines alone. A first creation may already include an image. Accept a legitimate pair created by another tool if it passes the same checks.

## 3. Reproducible drawing

Use two paths feeding one final renderer.

- **Word face.** With no supplied asset, make a stable composition from the dot ID and that occurrence's body. Start with at most nine phrase tiles, area related to source length, deterministic tone per phrase and one repeated identity motif. A repeated body under the same ID produces the same face at a fixed size. Avoid randomness on page load. No language model, remote font or generated text is needed.
- **Picture face.** Use the stored, decoded image. Correct orientation and crop before encoding. Apply any destructive author adjustments once at import. At draw time map the face through the same perspective used in the stack. Preserve square output pixels, sample brightness and apply a versioned ink pattern. Never dither an already dithered thumbnail a second time.

**C06 · Renderer contract.** The decoded small source, renderer version, output geometry, density, effective look, ink settings and any abandonment treatment determine the output. For a word face include the ID, body digest and word renderer version. Cache keys must contain everything the output depends on. An abandoned appearance can be applied outside the image if the same rule is used in preview and reader. An asset still belonging to one historical version can be cached independently of that version's title.

The proposed renderer stretches the 2nd–98th percentile luminance range, modestly increases contrast, then uses ordered thresholds, halftone, hatching or a hard threshold. Flat inputs need a defined fallback avoiding division by zero. Keep the darkest marks in primary ink, mid-tone marks in the optional accent and blank paper transparent or white. Use consistent input conversion and rounding. Test a pale accent beside a dark one. Colour conveys no required state.

Freeze renderer 1 only after checking its sample patterns, matrix phase, orientation, threshold ties, percentile rounding, decoder output, empty tile fallback, flat tone handling and accent mapping into a small golden corpus. Pin decoding dependencies. The version number protects those choices. If an algorithm becomes intentionally different, introduce a new renderer and retain the old decoder. A missing historical renderer should show a labelled fallback with the authored settings. Never silently redraw it as the latest treatment.

**C07 · Delivery.** Produce small indexed or monochrome images at build time, grouped by content hash. Prefer a reusable file over embedding every face twice in HTML and hydration data. Send only the faces needed for the visible stacks. Defer older or high-density faces until interaction. The public reading path requires no WebGL context per image. A face is decorative when its title is already present. Supply a useful text link and keep purely decorative bitmaps out of the accessibility tree.

## 4. What the experiments established

The sandbox's December 12 trial used a single dusk skyline. Its recorded estimates were about 2.6 kB for a 160-pixel colour source and 1.9 kB in greyscale. A monochrome rendered face ranged from about 0.6 to 0.9 kB. Two inks came to about 1.1 kB. Those observations make a few kilobytes plausible. They do not set a universal bound.

In a new trial separate the stored source, each rendered file and the total compressed page transfer. Measure the exact bytes before wrapping, how much the page adds and how many historical assets the opening screen fetched. High-entropy foliage, dark interiors, diagrams, faces, skies, an almost white photograph and tiny type should all be represented. Compare two adjacent crops at the smallest size. Random grain, error diffusion and full-colour output stay experiments until they justify their instability or cost.

## 5. Acceptance sequence

1. Create a text-only dot and confirm its face is stable through rebuilds.
2. Preview a picture, adjust crop, then cancel. Assert no repo, index or draft-content changes.
3. Import with an accent. Confirm preview and build have identical target pixels. Verify the bundle transition and exact source size.
4. Change only the look. The source blob stays identical. The bundle version changes. No dependent requires review.
5. Edit the prose while keeping the image. The layer changes even if the face remains familiar.
6. Remove the image. Navigate across all five states and verify each occurrence's own face, settings and assets.
7. Repeat with an evidence image alongside the cover. The evidence image must survive cover removal and a later change to it must affect a whole-document assumption.

[Next · Authoring](07-authoring.md)
