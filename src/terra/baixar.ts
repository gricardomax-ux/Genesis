import { ARQUIVOS, montar, type Arquivo, type DadosTerra } from './dados';

/** Muda quando os arquivos mudam, para o celular não ficar com os antigos. */
const VERSAO = '2';
const TOTAL = 8_100_000;

/** Endereço da foto da Lua. */
export const IMAGEM_LUA = `${import.meta.env.BASE_URL}terra/lua.webp?v=${VERSAO}`;

/** Baixa e monta o planeta. `aoAndar` recebe a fração já baixada. */
export async function baixarTerra(
  aoAndar: (fracao: number) => void,
): Promise<{ dados: DadosTerra; cor: Uint8ClampedArray }> {
  let baixado = 0;
  const baixar = async (nome: string): Promise<Blob> => {
    const r = await fetch(`${import.meta.env.BASE_URL}terra/${nome}?v=${VERSAO}`);
    if (!r.ok || !r.body) throw new Error('Não consegui baixar o planeta.');
    const partes: BlobPart[] = [];
    const leitor = r.body.getReader();
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      partes.push(value as Uint8Array<ArrayBuffer>);
      baixado += value.length;
      aoAndar(Math.min(1, baixado / TOTAL));
    }
    return new Blob(partes);
  };
  const [cor, ...arquivos] = await Promise.all([
    baixar('cor.webp').then(lerCor),
    ...ARQUIVOS.map(async (nome) => {
      const fluxo = (await baixar(`${nome}.bin`)).stream().pipeThrough(new DecompressionStream('gzip'));
      return [nome, new Uint8Array(await new Response(fluxo).arrayBuffer())] as const;
    }),
  ]);
  return { dados: montar(Object.fromEntries(arquivos) as Record<Arquivo, Uint8Array>), cor };
}

/** Pontos RGBA da foto do planeta. */
async function lerCor(b: Blob): Promise<Uint8ClampedArray> {
  const im = await createImageBitmap(b);
  const tela = document.createElement('canvas');
  tela.width = im.width;
  tela.height = im.height;
  const c = tela.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(im, 0, 0);
  im.close();
  const d = c.getImageData(0, 0, tela.width, tela.height).data;
  tela.width = tela.height = 0;
  return d;
}
