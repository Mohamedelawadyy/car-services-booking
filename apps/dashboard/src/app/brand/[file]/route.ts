import { readFile } from 'node:fs/promises';
import { readBrandFile } from '@/lib/brand';

export async function GET(
  _: Request,
  { params }: { params: Promise<{ file: string }> },
): Promise<Response> {
  const found = await readBrandFile((await params).file);
  if (!found) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(await readFile(found.path)), {
    headers: { 'content-type': found.type, 'cache-control': 'public, max-age=3600' },
  });
}
