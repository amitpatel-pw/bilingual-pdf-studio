export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const rawUrl = req.query.url;
  if (!rawUrl || typeof rawUrl !== 'string') {
    return res.status(400).json({ error: 'Missing ?url= parameter' });
  }

  try {
    let targetUrl = rawUrl.trim();

    // Convert Google Drive share links to direct download links
    const driveFileMatch = targetUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    const driveOpenMatch = targetUrl.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/);
    const driveUcMatch = targetUrl.match(/drive\.google\.com\/uc\?.*id=([a-zA-Z0-9_-]+)/);
    const gdocMatch = targetUrl.match(/docs\.google\.com\/document\/d\/([a-zA-Z0-9_-]+)/);

    if (gdocMatch) {
      targetUrl = `https://docs.google.com/document/d/${gdocMatch[1]}/export?format=docx`;
    } else if (driveFileMatch || driveOpenMatch || driveUcMatch) {
      const id = (driveFileMatch || driveOpenMatch || driveUcMatch)[1];
      targetUrl = `https://drive.google.com/uc?export=download&id=${id}`;
    }

    const response = await fetch(targetUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; BilingualPDFStudio/1.0)',
      },
    });

    if (!response.ok) {
      return res.status(response.status).json({
        error: `Failed to fetch file (HTTP ${response.status}). Make sure the Google Drive link is set to "Anyone with the link can view".`,
      });
    }

    const contentType = response.headers.get('content-type') || 'application/octet-stream';
    if (contentType.includes('text/html')) {
      return res.status(400).json({
        error: 'Received an HTML page instead of a PDF/DOCX file. Please ensure the Google Drive link is public ("Anyone with the link").',
      });
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(buffer);
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Error fetching remote file' });
  }
}
