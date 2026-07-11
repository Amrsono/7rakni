// api/check.js
// Serverless function to poll Replicate prediction status using prediction ID

export default async function handler(req, res) {
  // Set CORS headers
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, x-replicate-token'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const { id } = req.query;
  if (!id) {
    res.status(400).json({ error: 'Missing prediction ID parameter' });
    return;
  }

  // 1. Get Replicate Token
  const token = req.headers['x-replicate-token'] || process.env.REPLICATE_API_TOKEN;
  if (!token) {
    res.status(401).json({ 
      error: 'No Replicate API Token found. Please enter your API token in the Settings tab.' 
    });
    return;
  }

  try {
    // 2. Fetch status from Replicate
    const response = await fetch(`https://api.replicate.com/v1/predictions/${id}`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    const data = await response.json();
    if (!response.ok) {
      res.status(response.status).json({ error: data.detail || 'Replicate API error' });
      return;
    }

    res.status(200).json(data);

  } catch (error) {
    console.error('Check handler error:', error);
    res.status(500).json({ error: error.message || 'Internal Server Error' });
  }
}
