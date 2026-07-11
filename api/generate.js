// api/generate.js
// Serverless function to handle AI generation starts via Replicate or Gemini

export default async function handler(req, res) {
  // Set CORS headers
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, x-replicate-token, x-gemini-key, x-goog-api-key'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  // 1. Get Tokens
  const replicateToken = req.headers['x-replicate-token'] || process.env.REPLICATE_API_TOKEN;
  const geminiKey = req.headers['x-gemini-key'] || req.headers['x-goog-api-key'] || process.env.GEMINI_API_KEY;

  // Probe request / token detection
  const { type, input } = req.body || {};
  if (!type && !input) {
    if (replicateToken || geminiKey) {
      res.status(200).json({
        status: 'ok',
        replicateServerKeySet: !!process.env.REPLICATE_API_TOKEN,
        geminiServerKeySet: !!process.env.GEMINI_API_KEY
      });
      return;
    } else {
      res.status(401).json({ 
        error: 'No API Keys configured. Please configure a Replicate API Token or Gemini API Key in the Settings tab.' 
      });
      return;
    }
  }

  if (!type || !input) {
    res.status(400).json({ error: 'Missing type or input fields' });
    return;
  }

  // Validate token presence based on action type
  if (type === 'text-to-image') {
    if (!replicateToken && !geminiKey) {
      res.status(401).json({ 
        error: 'No API Keys found. Please enter your Gemini API Key or Replicate API Token in the Settings tab.' 
      });
      return;
    }
  } else {
    // All other functions currently rely on Replicate models
    if (!replicateToken) {
      res.status(401).json({ 
        error: `The '${type}' feature requires a Replicate API Token. Please enter it in the Settings tab.` 
      });
      return;
    }
  }

  try {
    // A. Special Case: Gemini Text to Image (Imagen 3)
    if (type === 'text-to-image' && geminiKey) {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${geminiKey}`;
      
      const response = await fetch(geminiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          instances: [
            {
              prompt: input.prompt
            }
          ],
          parameters: {
            sampleCount: 1,
            aspectRatio: input.aspectRatio || '1:1'
          }
        })
      });

      const data = await response.json();
      if (!response.ok) {
        res.status(response.status).json({ error: data.error?.message || 'Gemini API error' });
        return;
      }

      if (!data.predictions || data.predictions.length === 0) {
        res.status(500).json({ error: 'Gemini returned no generated images' });
        return;
      }

      const base64Image = data.predictions[0].bytesBase64Encoded;
      const mimeType = data.predictions[0].mimeType || 'image/png';
      const imageUrl = `data:${mimeType};base64,${base64Image}`;

      res.status(200).json({
        id: `gemini-${Date.now()}`,
        status: 'succeeded',
        output: [imageUrl]
      });
      return;
    }

    // B. Replicate Fallback/Normal Pipeline
    let modelOwner = '';
    let modelName = '';
    let modelInput = {};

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
          image: input.image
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
          face: input.image,
          audio: input.audio,
          pads: '0 10 0 0',
          smooth: true,
          fps: 25
        };
        break;

      case 'tts':
        modelOwner = 'suno-ai';
        modelName = 'bark';
        modelInput = {
          prompt: input.prompt,
          text_temp: 0.7,
          waveform_temp: 0.7
        };
        break;

      case 'text-to-video':
        // Text-to-video requires generating an image first, then animating it!
        // Generate via Gemini or Replicate Flux depending on keys available
        const imgUrl = await generateStartingImage(input.prompt, replicateToken, geminiKey, input.aspectRatio);
        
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

    // Dispatch prediction to Replicate
    const replicateUrl = `https://api.replicate.com/v1/models/${modelOwner}/${modelName}/predictions`;
    const headers = {
      'Authorization': `Bearer ${replicateToken}`,
      'Content-Type': 'application/json'
    };
    
    // We can omit Prefer: wait=false since default is async, or we can use Prefer: wait=1
    // to give fast models a chance to complete synchronously.
    headers['Prefer'] = 'wait=1';

    const response = await fetch(replicateUrl, {
      method: 'POST',
      headers: headers,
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

// Helper function to generate a starting frame image synchronously for Text-to-Video
async function generateStartingImage(prompt, replicateToken, geminiKey, aspectRatio = '16:9') {
  if (geminiKey) {
    try {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${geminiKey}`;
      const response = await fetch(geminiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          instances: [{ prompt }],
          parameters: { sampleCount: 1, aspectRatio }
        })
      });

      const data = await response.json();
      if (response.ok && data.predictions && data.predictions.length > 0) {
        const base64Image = data.predictions[0].bytesBase64Encoded;
        const mimeType = data.predictions[0].mimeType || 'image/png';
        return `data:${mimeType};base64,${base64Image}`;
      } else {
        console.warn('Gemini starting image generation failed, falling back to Flux:', data);
      }
    } catch (e) {
      console.error('Error generating starting image via Gemini, falling back to Flux:', e);
    }
  }

  if (replicateToken) {
    // Trigger Flux prediction
    const response = await fetch('https://api.replicate.com/v1/models/black-forest-labs/flux-schnell/predictions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${replicateToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        input: {
          prompt: prompt,
          aspect_ratio: aspectRatio === '16:9' ? '16:9' : aspectRatio === '9:16' ? '9:16' : aspectRatio === '1:1' ? '1:1' : '1:1',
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
        headers: { 'Authorization': `Bearer ${replicateToken}` }
      });
      prediction = await checkRes.json();
    }
    throw new Error('Timeout waiting for starting image generation');
  }

  throw new Error('No API Keys configured to generate starting frame');
}
