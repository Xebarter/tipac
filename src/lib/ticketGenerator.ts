import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';

interface TicketData {
  id: string;
  event: {
    title: string;
    date: string;
    location: string;
    organizer_name?: string;
    organizer_logo_url?: string;
    sponsor_logos?: Array<{ url: string; name: string }>;
  };
  buyer_name: string;
  buyer_phone: string;
  purchase_channel: string;
  confirmation_code?: string;
}

type SponsorWithData = NonNullable<TicketData['event']['sponsor_logos']>[number] & {
  dataUrl: string | null;
};

interface TicketAssets {
  qrDataUrl: string;
  organizerLogoDataUrl: string | null;
  sponsors: SponsorWithData[];
}

// ISO A6 in PDF points
const A6_WIDTH = 297.64;
const A6_HEIGHT = 419.53;
const PAGE_MARGIN = 12;
const CONTENT_WIDTH = A6_WIDTH - PAGE_MARGIN * 2;
const MIN_SCALE = 0.55;

const FONTS = {
  Roboto: {
    normal: 'Roboto-Regular.ttf',
    bold: 'Roboto-Medium.ttf',
    italics: 'Roboto-Italic.ttf',
    bolditalics: 'Roboto-MediumItalic.ttf'
  }
};

/**
 * Pre-loads the heavy PDF libraries (pdfmake, fonts, qrcode) in the background
 * so ticket generation is near-instant once a payment is confirmed.
 */
export function warmUpTicketGenerator(): void {
  if (typeof window === 'undefined') return;
  void Promise.all([
    import('pdfmake/build/pdfmake'),
    import('pdfmake/build/vfs_fonts'),
    import('qrcode'),
  ]).catch(() => {
    /* best-effort warm-up only */
  });
}

async function loadPdfMake(): Promise<any> {
  const pdfMakeModule = await import('pdfmake/build/pdfmake');
  const pdfFontsModule = await import('pdfmake/build/vfs_fonts');

  const pdfMake: any = (pdfMakeModule as any).default || pdfMakeModule;
  const pdfFonts: any = (pdfFontsModule as any).default || pdfFontsModule;

  let vfs: any;
  if (pdfFonts && pdfFonts.pdfMake && pdfFonts.pdfMake.vfs) {
    vfs = pdfFonts.pdfMake.vfs;
  } else if (pdfFonts && pdfFonts.vfs) {
    vfs = pdfFonts.vfs;
  }
  if (vfs) {
    pdfMake.vfs = vfs;
  }
  return pdfMake;
}

async function fetchImageAsDataUrl(imageUrl: string): Promise<string | null> {
  if (!imageUrl || typeof window === 'undefined') {
    return null;
  }

  try {
    const response = await fetch(imageUrl, { mode: 'cors' });
    if (!response.ok) {
      return null;
    }

    const blob = await response.blob();

    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error('Failed to read image blob'));
      reader.readAsDataURL(blob);
    });
  } catch (error) {
    console.error('Failed to fetch image for PDF rendering:', error);
    return null;
  }
}

async function loadTicketAssets(ticketData: TicketData): Promise<TicketAssets> {
  const QRCode = (await import('qrcode')).default;
  const qrDataUrl = await QRCode.toDataURL(ticketData.id, {
    width: 300,
    margin: 2,
    color: {
      dark: '#000000',
      light: '#ffffff'
    }
  });

  const [organizerLogoDataUrl, sponsors] = await Promise.all([
    ticketData.event.organizer_logo_url
      ? fetchImageAsDataUrl(ticketData.event.organizer_logo_url)
      : Promise.resolve(null),
    Promise.all(
      (ticketData.event.sponsor_logos || []).map(async sponsor => ({
        ...sponsor,
        dataUrl: await fetchImageAsDataUrl(sponsor.url)
      }))
    )
  ]);

  return { qrDataUrl, organizerLogoDataUrl, sponsors };
}

/**
 * Builds the content of ONE ticket. Every size (fonts, margins, images) is
 * multiplied by `k`, which lets us shrink the whole ticket uniformly until it
 * fits on a single A6 page.
 */
function buildTicketContent(ticketData: TicketData, assets: TicketAssets, k: number): Content[] {
  const z = (n: number) => Math.round(n * k * 100) / 100;
  const content: Content[] = [];

  const noBorders = (padV = 0, padH = 0) => ({
    hLineWidth: () => 0,
    vLineWidth: () => 0,
    paddingLeft: () => padH,
    paddingRight: () => padH,
    paddingTop: () => padV,
    paddingBottom: () => padV
  });

  // A full-width coloured band holding some content
  const band = (inner: Content[], fill: string, padV: number, margin: [number, number, number, number]): Content => ({
    table: {
      widths: ['*'],
      body: [[{ stack: inner, fillColor: fill, margin: [z(6), z(padV), z(6), z(padV)] as [number, number, number, number] }]]
    },
    layout: noBorders(),
    margin
  });

  // ========== HEADER ==========
  const organizerName = ticketData.event.organizer_name || 'TIPAC';
  if (assets.organizerLogoDataUrl) {
    content.push({
      columns: [
        {
          width: 'auto',
          image: assets.organizerLogoDataUrl,
          fit: [z(50), z(40)],
          margin: [0, 0, z(8), 0]
        },
        {
          width: '*',
          text: organizerName,
          fontSize: z(18),
          bold: true,
          color: '#8B0000',
          margin: [0, z(8), 0, 0]
        }
      ] as any[],
      columnGap: z(6),
      margin: [0, 0, 0, z(6)]
    });
  } else {
    content.push({
      text: organizerName,
      fontSize: z(20),
      bold: true,
      color: '#8B0000',
      alignment: 'center' as const,
      margin: [0, 0, 0, z(6)]
    });
  }

  // Decorative divider
  content.push({
    canvas: [
      { type: 'line', x1: 0, y1: 0, x2: CONTENT_WIDTH, y2: 0, lineWidth: 2, lineColor: '#8B0000' },
      { type: 'line', x1: 0, y1: z(3), x2: CONTENT_WIDTH, y2: z(3), lineWidth: 1, lineColor: '#FFD700' }
    ],
    margin: [0, 0, 0, z(8)]
  });

  // ========== EVENT TITLE ==========
  content.push(
    band(
      [
        {
          text: ticketData.event.title.toUpperCase(),
          fontSize: z(14),
          bold: true,
          color: 'white',
          alignment: 'center' as const
        }
      ],
      '#8B0000',
      6,
      [0, 0, 0, z(8)]
    )
  );

  // ========== EVENT DETAILS ==========
  const detailLabel = (text: string) => ({ text, bold: true, fontSize: z(9), color: '#333333' });
  const detailValue = (text: string) => ({ text, fontSize: z(9), color: '#555555' });

  content.push({
    table: {
      widths: ['22%', '78%'],
      body: [
        [
          detailLabel('Date:'),
          detailValue(
            new Date(ticketData.event.date).toLocaleDateString('en-US', {
              weekday: 'long',
              year: 'numeric',
              month: 'long',
              day: 'numeric'
            })
          )
        ],
        [detailLabel('Venue:'), detailValue(ticketData.event.location)]
      ]
    },
    layout: noBorders(z(1.5), z(2)),
    margin: [0, 0, 0, z(8)]
  });

  // ========== TICKET INFORMATION ==========
  content.push(
    band(
      [
        {
          text: 'TICKET INFORMATION',
          fontSize: z(11),
          bold: true,
          color: '#8B0000',
          alignment: 'center' as const
        }
      ],
      '#F5F5F5',
      3,
      [0, 0, 0, z(4)]
    )
  );

  const infoLabel = (text: string) => ({ text, bold: true, fontSize: z(8), color: '#333333' });
  const infoValue = (text: string) => ({ text, fontSize: z(8), color: '#555555' });

  const infoRows: any[] = [
    [infoLabel('Ticket ID:'), infoValue(ticketData.id.substring(0, 12).toUpperCase())],
    [infoLabel('Full Name:'), infoValue(ticketData.buyer_name)],
    [infoLabel('Phone Number:'), infoValue(ticketData.buyer_phone)],
    [infoLabel('Purchase Channel:'), infoValue(ticketData.purchase_channel)]
  ];
  if (ticketData.confirmation_code) {
    infoRows.push([infoLabel('Confirmation Code:'), infoValue(ticketData.confirmation_code)]);
  }

  content.push({
    table: {
      widths: ['38%', '62%'],
      body: infoRows
    },
    layout: {
      hLineWidth: (i: number, node: any) => (i > 0 && i < node.table.body.length ? 0.5 : 0),
      vLineWidth: () => 0,
      hLineColor: () => '#EEEEEE',
      paddingLeft: () => z(2),
      paddingRight: () => z(2),
      paddingTop: () => z(2),
      paddingBottom: () => z(2)
    },
    margin: [0, 0, 0, z(6)]
  });

  // ========== QR CODE ==========
  content.push({
    text: 'SCAN TO VERIFY TICKET',
    fontSize: z(8),
    bold: true,
    color: '#666666',
    alignment: 'center' as const,
    margin: [0, 0, 0, z(3)]
  });

  content.push({
    image: assets.qrDataUrl,
    width: z(88),
    height: z(88),
    alignment: 'center' as const,
    margin: [0, 0, 0, z(2)]
  });

  content.push({
    text: ticketData.id.substring(0, 12).toUpperCase(),
    fontSize: z(7),
    color: '#999999',
    alignment: 'center' as const,
    margin: [0, 0, 0, z(5)]
  });

  // ========== SPONSORS ==========
  if (assets.sponsors.length > 0) {
    content.push({
      canvas: [
        { type: 'line', x1: 0, y1: 0, x2: CONTENT_WIDTH, y2: 0, lineWidth: 1, lineColor: '#8B0000' },
        { type: 'line', x1: 0, y1: z(3), x2: CONTENT_WIDTH, y2: z(3), lineWidth: 0.5, lineColor: '#CCCCCC', dash: { length: 4 } }
      ],
      margin: [0, 0, 0, z(5)]
    });

    content.push({
      text: 'PROUDLY SPONSORED BY',
      fontSize: z(8),
      bold: true,
      color: '#8B0000',
      alignment: 'center' as const,
      margin: [0, 0, 0, z(3)]
    });

    const sponsorCells: Content[] = assets.sponsors.map(sponsor => {
      const stackItems: Content[] = [];
      if (sponsor.dataUrl) {
        stackItems.push({
          image: sponsor.dataUrl,
          fit: [z(40), z(22)],
          alignment: 'center' as const,
          margin: [0, 0, 0, z(1)]
        });
      }
      stackItems.push({
        text: sponsor.name,
        fontSize: z(5.5),
        alignment: 'center' as const,
        color: '#555555'
      });
      return { stack: stackItems, width: '*', margin: [z(2), 0, z(2), z(3)] } as Content;
    });

    // rows of 3 sponsors; pad the last row so the columns stay evenly sized
    for (let i = 0; i < sponsorCells.length; i += 3) {
      const row = sponsorCells.slice(i, i + 3);
      while (row.length < 3) {
        row.push({ text: '', width: '*' } as Content);
      }
      content.push({ columns: row as any[], columnGap: z(4), margin: [0, 0, 0, z(1)] });
    }

    content.push({ text: '', margin: [0, 0, 0, z(3)] });
  }

  // ========== FOOTER ==========
  content.push(
    band(
      [
        {
          text: 'THANK YOU FOR YOUR PURCHASE!',
          fontSize: z(9),
          bold: true,
          color: 'white',
          alignment: 'center' as const,
          margin: [0, 0, 0, z(2)]
        },
        {
          text: 'Please present this ticket at the entrance',
          fontSize: z(7),
          color: '#FFD700',
          alignment: 'center' as const
        }
      ],
      '#8B0000',
      5,
      [0, 0, 0, 0]
    )
  );

  return content;
}

function buildDocDefinition(
  content: Content[],
  pageSize: TDocumentDefinitions['pageSize']
): TDocumentDefinitions {
  return {
    pageSize,
    pageMargins: [PAGE_MARGIN, PAGE_MARGIN, PAGE_MARGIN, PAGE_MARGIN] as [number, number, number, number],
    content,
    defaultStyle: { font: 'Roboto' }
  };
}

/**
 * Renders the ticket on a page of unlimited height and returns the height it
 * actually needs (including page margins), in PDF points.
 */
async function measureTicketHeight(pdfMake: any, content: Content[]): Promise<number | null> {
  try {
    const docDefinition = buildDocDefinition(content, { width: A6_WIDTH, height: 'auto' });
    const buffer: Uint8Array = await new Promise(resolve => {
      pdfMake.createPdf(docDefinition, undefined, FONTS).getBuffer((result: Uint8Array) => resolve(result));
    });

    const text = new TextDecoder('latin1').decode(buffer);
    const match = text.match(/\/MediaBox\s*\[\s*0\s+0\s+[\d.]+\s+([\d.]+)\s*\]/);
    const height = match ? parseFloat(match[1]) : NaN;
    return Number.isFinite(height) ? height : null;
  } catch (error) {
    console.error('Could not measure ticket height:', error);
    return null;
  }
}

/**
 * Finds the largest scale (<= 1) at which the ticket fits on one A6 page.
 */
async function findFitScale(pdfMake: any, ticketData: TicketData, assets: TicketAssets): Promise<number> {
  let scale = 1;
  const usable = A6_HEIGHT - PAGE_MARGIN * 2;

  for (let attempt = 0; attempt < 5; attempt++) {
    const height = await measureTicketHeight(pdfMake, buildTicketContent(ticketData, assets, scale));
    if (height === null) return scale;

    const needed = height - PAGE_MARGIN * 2;
    // small safety gap so rounding never pushes content onto a 2nd page
    if (needed <= usable - 2) return scale;

    scale = Math.max(MIN_SCALE, scale * ((usable - 4) / needed));
    if (scale <= MIN_SCALE) return MIN_SCALE;
  }

  return scale;
}

function renderBlob(pdfMake: any, docDefinition: TDocumentDefinitions): Promise<Blob> {
  const pdfDoc = pdfMake.createPdf(docDefinition, undefined, FONTS);
  return new Promise<Blob>(resolve => {
    pdfDoc.getBlob((blob: Blob) => resolve(blob));
  });
}

/** Generates a single ticket as a one-page A6 PDF. */
export async function generateTicketPDF(ticketData: TicketData): Promise<Blob> {
  const pdfMake = await loadPdfMake();
  const assets = await loadTicketAssets(ticketData);
  const scale = await findFitScale(pdfMake, ticketData, assets);

  return renderBlob(
    pdfMake,
    buildDocDefinition(buildTicketContent(ticketData, assets, scale), 'A6')
  );
}

/** Generates several tickets in one PDF: exactly one A6 page per ticket. */
export async function generateMultiTicketPDF(ticketsData: TicketData[]): Promise<Blob> {
  const pdfMake = await loadPdfMake();
  const content: Content[] = [];

  for (let i = 0; i < ticketsData.length; i++) {
    const ticketData = ticketsData[i];
    const assets = await loadTicketAssets(ticketData);
    const scale = await findFitScale(pdfMake, ticketData, assets);

    const ticketContent = buildTicketContent(ticketData, assets, scale);
    content.push({
      stack: ticketContent,
      ...(i > 0 ? { pageBreak: 'before' as const } : {})
    } as Content);
  }

  return renderBlob(pdfMake, buildDocDefinition(content, 'A6'));
}
