/// <reference lib="webworker" />
import { resolveBlock, type BlockDef } from './blocks';
import { meshChunk, packMesh, type AtlasJson, type PackedMesh } from './mesher';
import type { ChunkData } from './chunk';

let palette: BlockDef[] = [];
let atlas: AtlasJson;

export type WorkerIn =
  | { type: 'init'; palette: string[]; atlas: AtlasJson }
  | { type: 'mesh'; key: string; chunk: ChunkData; px?: ChunkData; nx?: ChunkData; pz?: ChunkData; nz?: ChunkData };
export type WorkerOut = { type: 'mesh'; key: string; mesh: PackedMesh };

self.onmessage = (ev: MessageEvent<WorkerIn>) => {
  const m = ev.data;
  if (m.type === 'init') {
    palette = m.palette.map(resolveBlock);
    atlas = m.atlas;
    return;
  }
  const mesh = packMesh(meshChunk(m.chunk, { px: m.px, nx: m.nx, pz: m.pz, nz: m.nz }, palette, atlas));
  const transfer: Transferable[] = [];
  for (const part of [mesh.opaque, mesh.cutout, mesh.transparent]) {
    transfer.push(part.positions.buffer, part.normals.buffer, part.uvs.buffer, part.colors.buffer, part.glow.buffer, part.indices.buffer);
  }
  (self as unknown as Worker).postMessage({ type: 'mesh', key: m.key, mesh } satisfies WorkerOut, transfer);
};
