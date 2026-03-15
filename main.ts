import * as pl from "npm:nodejs-polars@0.18.0";

async function fetchObjectToArtist(baseUrl: URL) {
  let response = await fetch(new URL("objects_constituents.csv", baseUrl));
  let objectToArtist = pl.readCSV(await response.text(), { quoteChar: '"' })
    .filter(pl.col("role").eq(pl.lit("artist"))).sort({ by: "displayorder" })
    .groupBy("objectid").first().select("objectid", "constituentid");

  return objectToArtist;
}

async function fetchImages(baseUrl: URL) {
  let response = await fetch(new URL("published_images.csv", baseUrl));
  let publishedImages = pl.readCSV(await response.text(), { quoteChar: '"' })
    .select(
      pl.col("depictstmsobjectid").alias("objectid"),
      pl.col("uuid"),
      pl.col("iiifthumburl").alias("thumburl"),
    );
  return publishedImages;
}

async function fetchConstituents(baseUrl: URL) {
  let response = await fetch(new URL("constituents.csv", baseUrl));
  let constituents = pl.readCSV(await response.text(), { quoteChar: '"' })
    .select(
      "constituentid",
      pl.col("forwarddisplayname").alias("name"),
      pl.col("visualbrowsernationality").alias("nationality"),
    );

  return constituents;
}

async function fetchObjects(baseUrl: URL) {
  const response = await fetch(new URL("objects.csv", baseUrl));

  let objects: pl.DataFrame = pl.readCSV(await response.text(), {
    quoteChar: '"',
  });

  objects = objects.select(
    pl.col("objectid"),
    pl.col("title"),
    pl.col("beginyear").as("year"),
    pl.col("medium"),
    pl.col("visualbrowserclassification").as("type"),
  );

  return objects;
}

const CONCURRENCY = 5;
const DELAY_MS = 200;
const MAX_RETRIES = 3;

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function downloadOne(url: string, filepath: string): Promise<boolean> {
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(url);
      if (response.status === 429 || response.status === 503) {
        const wait = DELAY_MS * Math.pow(2, attempt);
        console.warn(`Rate limited on ${url}, retrying in ${wait}ms...`);
        await delay(wait);
        continue;
      }
      if (!response.ok) {
        console.warn(`Failed to fetch ${url}: ${response.status}`);
        return false;
      }
      const blob = await response.blob();
      await Deno.writeFile(filepath, new Uint8Array(await blob.arrayBuffer()));
      return true;
    } catch (err) {
      console.warn(`Error fetching ${url} (attempt ${attempt + 1}): ${err}`);
      await delay(DELAY_MS * Math.pow(2, attempt));
    }
  }
  return false;
}

async function downloadImages(urls: string[], folder: string = "images") {
  await Deno.mkdir(folder, { recursive: true });

  let downloaded = 0;
  let skipped = 0;
  let failed = 0;

  for (let i = 0; i < urls.length; i += CONCURRENCY) {
    const batch = urls.slice(i, i + CONCURRENCY);
    const promises = batch.map(async (url, j) => {
      const idx = i + j;
      const filename = url.split("/").slice(-1)[0];
      const filepath = `${folder}/img${idx}-${filename}`;

      try {
        await Deno.stat(filepath);
        skipped++;
        console.log(`[${idx + 1}/${urls.length}] skipped (exists): ${url}`);
        return;
      } catch { /* file doesn't exist, proceed */ }

      console.log(`[${idx + 1}/${urls.length}] downloading: ${url}`);
      const ok = await downloadOne(url, filepath);
      if (ok) downloaded++;
      else failed++;
    });

    await Promise.all(promises);
    await delay(DELAY_MS);
  }

  console.log(
    `Done. Downloaded: ${downloaded}, Skipped: ${skipped}, Failed: ${failed}`,
  );
}

// Learn more at https://docs.deno.com/runtime/manual/examples/module_metadata#concepts
if (import.meta.main) {
  const baseUrl = new URL(
    "https://github.com/NationalGalleryOfArt/opendata/raw/refs/heads/main/data/",
  );
  const objects = await fetchObjects(baseUrl);
  const constituents = await fetchConstituents(baseUrl);
  const images = await fetchImages(baseUrl);
  const objectToArtist = await fetchObjectToArtist(baseUrl);

  let df = objects.join(objectToArtist, { on: "objectid" }).join(constituents, {
    on: "constituentid",
  }).join(images, { on: "objectid" })
    .select(pl.exclude("constituentid"))
    .sort({ by: "year", descending: true, nullsLast: true });

  console.log("df.height", df.height);
  console.log("random row");
  console.log(df.row(123));

  const dfOnlyDrawings = df.filter(pl.col("type").str.contains("drawing"));
  console.log("dfOnlyDrawings.height", dfOnlyDrawings.height);

  const urls = dfOnlyDrawings.getColumn("thumburl").toArray();
  await downloadImages(urls, "only_drawings");

  // const urls = df.getColumn("thumburl").toArray();
  // await downloadImages(urls);
}
