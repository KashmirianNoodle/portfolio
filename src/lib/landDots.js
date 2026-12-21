// Dotted-earth point cloud: draw the land shapes onto a small equirectangular
// canvas once, then keep the grid points that land on a filled pixel.
// (Point-in-polygon tests per dot were far too slow.)
import land from "world-atlas/land-110m.json";
import { feature } from "topojson-client";
import { geoEquirectangular, geoPath } from "d3-geo";

export function buildLandDots({ radius = 2, step = 1.5 } = {}) {
  const W = 720;
  const H = 360;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const projection = geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, H / 2]);
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  geoPath(projection, ctx)(feature(land, land.objects.land));
  ctx.fill();
  const pixels = ctx.getImageData(0, 0, W, H).data;

  const out = [];
  const deg = Math.PI / 180;
  for (let lat = -58; lat <= 82; lat += step) {
    const lonStep = step / Math.max(0.2, Math.cos(lat * deg));
    for (let lon = -180; lon < 180; lon += lonStep) {
      const x = Math.floor(((lon + 180) / 360) * W);
      const y = Math.floor(((90 - lat) / 180) * H);
      if (pixels[(y * W + x) * 4] < 128) continue;
      const phi = (90 - lat) * deg;
      const theta = (lon + 180) * deg;
      out.push(-radius * Math.sin(phi) * Math.cos(theta), radius * Math.cos(phi), radius * Math.sin(phi) * Math.sin(theta));
    }
  }
  return new Float32Array(out);
}
