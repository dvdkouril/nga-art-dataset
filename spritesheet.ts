async function discoverImages(folder: string): Promise<string[]> {
  const entries = Deno.readDir(folder);
  const urls: string[] = [];
  for await (const entry of entries) {
    if (entry.isFile && entry.name.endsWith(".jpg")) {
      urls.push(`${folder}/${entry.name}`);
    }
  }
  return urls;
}

// Learn more at https://docs.deno.com/runtime/manual/examples/module_metadata#concepts
if (import.meta.main) {
  const urls = await discoverImages("only_drawings");
  console.log(urls.length);
}
