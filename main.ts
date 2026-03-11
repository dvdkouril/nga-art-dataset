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
    // .withColumns(pl.col("objectid").isIn(publicDomainIds).alias("public")).sort(
    //   {
    //     by: "public",
    //   },
    // )
    .sort({ by: "year", descending: true, nullsLast: true });

  console.log("df.height", df.height);
}
