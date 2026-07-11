// api/generate.js
// Serverless function to handle AI generation starts via Replicate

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

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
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

  const { type, input } = req.body;
  if (!type || !input) {
    res.status(400).json({ error: 'Missing type or input fields' });
    return;
  }

  try {
    let modelOwner = '';
    let modelName = '';
    let modelInput = {};

    // 2. Map frontend requests to Replicate models
    switch (type) {
      case 'text-to-image':
        modelOwner = 'black-forest-labs';
        modelName = 'flux-schnell';
        modelInput = {
          prompt: input.prompt,
          aspect_ratio: input.aspectRatio || '1:1',
          output_format: 'webp',
          output_quality: 90,
          num_inference_steps: 4
        };
        break;

      case 'bg-remover':
        modelOwner = 'cjwbw';
        modelName = 'rembg';
        modelInput = {
          image: input.image // Base64 data URL or public URL
        };
        break;

      case 'upscale':
        modelOwner = 'nightmare-ai';
        modelName = 'real-esrgan';
        modelInput = {
          image: input.image,
          scale: input.scale || 4,
          face_enhance: true
        };
        break;

      case 'restore':
        modelOwner = 'tencentarc';
        modelName = 'gfpgan';
        modelInput = {
          img: input.image,
          scale: 2,
          version: '1.4'
        };
        break;

      case 'image-to-video':
        modelOwner = 'stability-ai';
        modelName = 'stable-video-diffusion';
        modelInput = {
          input_image: input.image,
          video_length: '14_frames_with_svd',
          sizing: 'keep_input_size',
          motion_bucket_id: input.motion || 127,
          fps: 6
        };
        break;

      case 'lipsync':
        modelOwner = 'yoyo-yanyan';
        modelName = 'wav2lip';
        modelInput = {
          face: input.image, // Base64 avatar/speaker
          audio: input.audio, // Base64 audio track
          pads: '0 10 0 0',
          smooth: true,
          fps: 25
        };
        break;

      case 'text-to-video':
        // Text-to-video requires generating an image first, then animating it!
        // We call Flux Schnell inside this function synchronously to keep it clean.
        const imgUrl = await generateFluxImage(input.prompt, token, input.aspectRatio);
        
        modelOwner = 'stability-ai';
        modelName = 'stable-video-diffusion';
        modelInput = {
          input_image: imgUrl,
          video_length: '14_frames_with_svd',
          sizing: 'keep_input_size',
          motion_bucket_id: input.motion || 127,
          fps: 6
        };
        break;

      default:
        res.status(400).json({ error: `Unsupported generation type: ${type}` });
        return;
    }

    // 3. Dispatch prediction to Replicate
    const replicateUrl = `https://api.replicate.com/v1/models/${modelOwner}/${modelName}/predictions`;
    const response = await fetch(replicateUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Prefer': 'wait=false' // Start asynchronously
      },
      body: JSON.stringify({ input: modelInput })
    });

    const data = await response.json();
    if (!response.ok) {
      res.status(response.status).json({ error: data.detail || data.error || 'Replicate API error' });
      return;
    }

    res.status(200).json(data);

  } catch (error) {
    console.error('Generation handler error:', error);
    res.status(500).json({ error: error.message || 'Internal Server Error' });
  }
}

// Helper function to generate a fast Flux image synchronously for Text-to-Video starting frames
async function generateFluxImage(prompt, token, aspectRatio = '16:9') {
  // Trigger Flux prediction
  const response = await fetch('https://api.replicate.com/v1/models/black-forest-labs/flux-schnell/predictions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      input: {
        prompt: prompt,
        aspect_ratio: aspectRatio,
        output_format: 'webp',
        num_inference_steps: 4
      }
    })
  });

  let prediction = await response.json();
  if (!response.ok) {
    throw new Error(prediction.detail || 'Flux image generation failed');
  }

  // Poll synchronously for up to 10 seconds (Flux Schnell is extremely fast, usually takes 1-2s)
  const maxAttempts = 6;
  for (let i = 0; i < maxAttempts; i++) {
    if (prediction.status === 'succeeded') {
      const output = prediction.output;
      return Array.isArray(output) ? output[0] : output;
    }
    if (prediction.status === 'failed' || prediction.status === 'canceled') {
      throw new Error('Flux image generation failed or was canceled');
    }

    // Wait 1.5 seconds
    await new Promise(resolve => setTimeout(resolve, 1500));

    const checkRes = await fetch(`https://api.replicate.com/v1/predictions/${prediction.id}`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    prediction = await checkRes.json();
  }

  throw new Error('Timeout waiting for starting image generation');
}
