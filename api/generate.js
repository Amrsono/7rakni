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
  const hfToken = req.headers['x-hf-token'] || process.env.HF_TOKEN;
  
  if (!type && !input) {
    if (replicateToken || geminiKey || hfToken) {
      res.status(200).json({
        status: 'ok',
        replicateServerKeySet: !!process.env.REPLICATE_API_TOKEN,
        geminiServerKeySet: !!process.env.GEMINI_API_KEY,
        hfServerKeySet: !!process.env.HF_TOKEN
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
    // A. Special Case: Gemini Text to Image (Gemini 2.0 Flash Image Generation)
    if (type === 'text-to-image' && geminiKey) {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${geminiKey}`;
      
      const response = await fetch(geminiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: input.prompt }] }],
          generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
        })
      });

      const data = await response.json();
      if (!response.ok) {
        res.status(response.status).json({ error: data.error?.message || 'Gemini API error' });
        return;
      }

      const parts = data.candidates?.[0]?.content?.parts || [];
      const imagePart = parts.find(p => p.inlineData);
      if (!imagePart) {
        res.status(500).json({ error: 'Gemini returned no generated images' });
        return;
      }

      const imageUrl = `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`;
      res.status(200).json({ id: `gemini-${Date.now()}`, status: 'succeeded', output: [imageUrl] });
      return;
    }

    // B. Replicate Fallback/Normal Pipeline
    let modelOwner = '';
    let modelName = '';
    let modelInput = {};

    switch (type) {
      case 'omni-gen': {
        const refImage = input.image || (input.slots && input.slots.find(Boolean)?.preview);
        if (refImage) {
          modelOwner = 'vectorspacelab';
          modelName = 'omnigen';
          modelInput = {
            prompt: input.prompt,
            height: 1024,
            width: 1024,
            guidance_scale: 2.5,
            inference_steps: 50
          };
          
          const slots = input.slots ? input.slots.filter(Boolean) : [];
          let finalPrompt = input.prompt || 'A photo of';
          
          if (slots.length > 0) {
            if (slots[0]) {
              modelInput.img1 = slots[0].preview;
              if (!finalPrompt.includes('<|image_1|>')) finalPrompt += ' <img><|image_1|></img>';
            }
            if (slots[1]) {
              modelInput.img2 = slots[1].preview;
              if (!finalPrompt.includes('<|image_2|>')) finalPrompt += ' <img><|image_2|></img>';
            }
            if (slots[2]) {
              modelInput.img3 = slots[2].preview;
              if (!finalPrompt.includes('<|image_3|>')) finalPrompt += ' <img><|image_3|></img>';
            }
          } else {
            modelInput.img1 = refImage;
            if (!finalPrompt.includes('<|image_1|>')) finalPrompt += ' <img><|image_1|></img>';
          }
          modelInput.prompt = finalPrompt;
        } else {
          modelOwner = 'black-forest-labs';
          modelName = 'flux-schnell';
          modelInput = {
            prompt: input.prompt,
            aspect_ratio: input.aspectRatio || '1:1',
            output_format: 'webp',
            output_quality: 90,
            num_inference_steps: 4
          };
        }
        break;
      }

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

      case 'object-brush':
      case 'inpaint':
        modelOwner = 'stability-ai';
        modelName = 'stable-diffusion-inpainting';
        modelInput = {
          image: input.image,
          mask: input.mask || input.image,
          prompt: input.prompt || 'inpainting high quality',
          num_inference_steps: 30
        };
        break;

      case 'upscaler':
      case 'upscale':
        modelOwner = 'nightmare-ai';
        modelName = 'real-esrgan';
        modelInput = {
          image: input.image,
          scale: input.scale || 4,
          face_enhance: true
        };
        break;

      case 'restoration':
      case 'restore':
        modelOwner = 'tencentarc';
        modelName = 'gfpgan';
        modelInput = {
          img: input.image,
          scale: 2,
          version: '1.4'
        };
        break;

      case 'voice-clone':
        modelOwner = 'lucataco';
        modelName = 'xtts-v2';
        modelInput = {
          text: input.prompt,
          language: input.language || 'en',
          speaker: input.speaker || 'https://replicate.delivery/pbxt/Jt79w0xsT64R1JsiJ0AQ5Kp9DIRtZdTW5jwqwicDd3UDTrJX/male.wav',
          cleanup_voice: true
        };
        break;

      case 'sfx':
        modelOwner = 'meta';
        modelName = 'audiogen';
        modelInput = {
          prompt: input.prompt,
          duration: input.duration || 5
        };
        break;

      case 'image-to-video': {
        let uploadedImagePath = input.image;
        if (input.image && input.image.startsWith('data:')) {
          uploadedImagePath = await uploadToGradioSpace(input.image, 'Lightricks/ltx-video-distilled');
          if (!uploadedImagePath.startsWith('http')) {
            uploadedImagePath = `https://lightricks-ltx-video-distilled.hf.space/file=${uploadedImagePath}`;
          }
        }

        const vidDuration = Math.min(8, Math.max(2, input.duration || 4));
        const vidFrames = Math.round(vidDuration * 6); // SVD runs at ~6fps, scale frames by duration

        modelOwner = 'stability-ai';
        modelName = 'stable-video-diffusion';
        modelInput = {
          input_image: uploadedImagePath,
          video_length: vidFrames <= 14 ? '14_frames_with_svd' : '25_frames_with_svd_xt',
          sizing: 'keep_input_size',
          motion_bucket_id: input.motion || 127,
          fps: 6,
          ...(input.loop ? { loop: true } : {})
        };
        break;
      }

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

      case 'faceswap':
        modelOwner = 'zsxkib';
        modelName = 'liveportrait';
        // zsxkib/liveportrait inputs: driving_video (target), source_image (face)
        // Actually wait, LivePortrait drives a source image using a driving video. 
        // If we want to replace the face IN the target video, it's a bit different. 
        // Wait, face swapping is FaceFusion, not LivePortrait. 
        // LivePortrait: animate a static face with a video of a person talking. 
        // FaceFusion (or similar): swap a face onto a video.
        // Let's use `lucataco/faceswap` or `fofr/face-swap`.
        modelOwner = 'lucataco';
        modelName = 'faceswap';
        modelInput = {
          target_video: input.video,
          swap_image: input.image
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

      case 'text-to-video': {
        const duration = input.duration || 8;
        // Wan 2.1 frame count formula: 16fps * duration + 1, capped at 161 (10s)
        const frames = Math.min(161, 16 * duration + 1);
        
        let finalPrompt = input.prompt || 'A cinematic video';
        const cameraOpts = [];
        if (input.cameraPan && input.cameraPan !== 'none') cameraOpts.push(`camera pan ${input.cameraPan}`);
        if (input.cameraTilt && input.cameraTilt !== 'none') cameraOpts.push(`camera tilt ${input.cameraTilt}`);
        if (input.cameraZoom && input.cameraZoom !== 'none') cameraOpts.push(`camera zoom ${input.cameraZoom}`);
        if (input.cameraRoll && input.cameraRoll !== 'none') cameraOpts.push(`camera roll ${input.cameraRoll}`);
        if (cameraOpts.length > 0) {
            finalPrompt += `, cinematic camera movement: ${cameraOpts.join(', ')}`;
        }

        modelOwner = 'wan-video';
        modelName = 'wan-2.1-1.3b';
        modelInput = {
          prompt: finalPrompt,
          frame_num: frames,
          resolution: '480p',
          aspect_ratio: (input.aspectRatio === '16:9' || input.aspectRatio === '9:16' || input.aspectRatio === '1:1') ? input.aspectRatio : '16:9',
          sample_shift: 8,
          sample_steps: 30,
          sample_guide_scale: 6
        };
        break;
      }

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

// Helper function to upload files directly to a Gradio Space's upload API
// This is necessary for spaces that expect a raw string path rather than a File component
async function uploadToGradioSpace(dataUri, spaceId) {
  const spaceUrl = `https://${spaceId.replace('/', '-')}.hf.space`;
  const mimeMatch = dataUri.match(/data:(.*?);/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const base64Data = dataUri.split(',')[1] || dataUri;
  const buffer = Buffer.from(base64Data, 'base64');
  const blob = new Blob([buffer], { type: mimeType });
  const fd = new FormData();
  fd.append('files', blob, 'upload.' + (mimeType.split('/')[1] || 'jpg'));
  
  const res = await fetch(spaceUrl + '/gradio_api/upload', {
    method: 'POST',
    body: fd
  });
  const data = await res.json();
  if (Array.isArray(data) && data.length > 0) {
    return typeof data[0] === 'string' ? data[0] : (data[0].path || data[0].url || data[0]);
  }
  throw new Error('Upload to space failed: ' + JSON.stringify(data));
}

// Helper function to generate a starting frame image synchronously for Text-to-Video
async function generateStartingImage(prompt, replicateToken, geminiKey, aspectRatio = '16:9') {
  if (geminiKey) {
    try {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${geminiKey}`;
      const response = await fetch(geminiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
        })
      });

      const data = await response.json();
      if (response.ok) {
        const parts = data.candidates?.[0]?.content?.parts || [];
        const imagePart = parts.find(p => p.inlineData);
        if (imagePart) {
          return `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`;
        }
      }
      console.warn('Gemini starting image generation failed, falling back to Flux:', data);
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
