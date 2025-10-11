import esbuild from "esbuild";

await esbuild.build({
  entryPoints: ["electron/main.js"],
  outfile: "dist/main.cjs",
  bundle: true,
  platform: "node",
  format: "cjs",
  sourcemap: true,
  external: ["electron"]
});
