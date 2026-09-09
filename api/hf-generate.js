// api/hf-generate.js
// Serverless function to call HuggingFace Gradio Spaces for free AI generation

const CORS_HEADERS = {
  'Access-Control-Allow-Credentials': 'true',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,OPTIONS,PATCH,DELETE,POST,PUT',
  'Access-Control-Allow-Headers':
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, x-hf-token'
};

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
    // Gradio 3 returned a string path directly. Gradio 4 returns a FileData object.
    return typeof data[0] === 'string' ? data[0] : (data[0].path || data[0].url || data[0]);
  }
  throw new Error('Upload to space failed: ' + JSON.stringify(data));
}

// Map of HuggingFace Space IDs and endpoints for each task type
const HF_SPACES = {
  'text-to-video': {
    space: 'Lightricks/ltx-video-distilled',
    api: '/text_to_video',
    description: 'LTX Video Distilled'
  },
  'image-to-video': {
    space: 'Lightricks/ltx-video-distilled',
    api: '/image_to_video',
    description: 'LTX Video Distilled (Img2Vid)'
  },
  'text-to-video-cog': {
    space: 'THUDM/CogVideoX-5B-Space',
    api: '/generate',
    description: 'CogVideoX 5B'
  },
  'lipsync': {
    space: 'manavisrani07/gradio-lipsync-wav2lip',
    api: '/generate',
    description: 'Wav2Lip Lip Sync'
  },
  'tts': {
    space: 'parler-tts/parler_tts_mini',
    api: '/gen_tts',
    description: 'Parler TTS'
  },
  'bg-remover': {
    space: 'briaai/RMBG-1.4',
    api: '/predict',
    description: 'Bria AI RMBG 1.4 Background Removal'
  },
  'object-brush': {
    space: 'fffiloni/FLUX.1-Fill-dev',
    api: '/predict',
    description: 'FLUX.1 Fill Inpainting'
  },
  'inpaint': {
    space: 'fffiloni/FLUX.1-Fill-dev',
    api: '/predict',
    description: 'FLUX.1 Fill Inpainting'
  },
  'upscaler': {
    space: 'doevent/Real-ESRGAN',
    api: '/predict',
    description: 'Real-ESRGAN Upscaler'
  },
  'upscale': {
    space: 'doevent/Real-ESRGAN',
    api: '/predict',
    description: 'Real-ESRGAN Upscaler'
  },
  'restoration': {
    space: 'sczhou/CodeFormer',
    api: '/predict',
    description: 'CodeFormer Face Restore'
  },
  'restore': {
    space: 'sczhou/CodeFormer',
    api: '/predict',
    description: 'CodeFormer Face Restore'
  },
  'omni-gen': {
    space: 'TencentARC/PhotoMaker-V2',
    api: '/generate_image',
    description: 'PhotoMaker V2 Multi-reference Consistency'
  }
};

export default async function handler(req, res) {
  // Set CORS headers for all responses
  Object.entries(CORS_HEADERS).forEach(([k, v]) => res.setHeader(k, v));

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const hfToken = req.headers['x-hf-token'] || process.env.HF_TOKEN || null;
  const { type, input } = req.body || {};

  if (!type || !input) {
    return res.status(400).json({ error: 'Missing type or input fields' });
  }

  const spaceInfo = HF_SPACES[type];
  if (!spaceInfo) {
    return res.status(400).json({ error: `Unsupported HuggingFace generation type: ${type}` });
  }

  try {
    // Dynamically import @gradio/client on the server side
    const { Client, handle_file } = await import('@gradio/client');

    const connectOptions = hfToken ? { hf_token: hfToken } : {};
    const client = await Client.connect(spaceInfo.space, connectOptions);

    // Helper to convert data URI to Blob for handle_file
    const getFileHandle = (uri) => {
      if (!uri) return null;
      if (uri.startsWith('http')) return handle_file(uri);
      if (uri.startsWith('data:')) {
        const mimeMatch = uri.match(/data:(.*?);/);
        const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
        const base64Data = uri.split(',')[1] || uri;
        const buffer = Buffer.from(base64Data, 'base64');
        return handle_file(new Blob([buffer], { type: mimeType }));
      }
      return uri; // string path or something else
    };

    let args = [];

    // Build arguments based on the task type
    switch (type) {
      case 'text-to-video': {
        let finalPrompt = input.prompt || 'A cinematic video';
        const cameraOpts = [];
        if (input.cameraPan && input.cameraPan !== 'none') cameraOpts.push(`camera pan ${input.cameraPan}`);
        if (input.cameraTilt && input.cameraTilt !== 'none') cameraOpts.push(`camera tilt ${input.cameraTilt}`);
        if (input.cameraZoom && input.cameraZoom !== 'none') cameraOpts.push(`camera zoom ${input.cameraZoom}`);
        if (input.cameraRoll && input.cameraRoll !== 'none') cameraOpts.push(`camera roll ${input.cameraRoll}`);
        if (cameraOpts.length > 0) {
            finalPrompt += `, cinematic camera movement: ${cameraOpts.join(', ')}`;
        }
        
        args = [
          finalPrompt,        // prompt
          'worst quality, inconsistent motion, blurry, jittery, distorted', // negative_prompt
          null,               // input_image_filepath
          null,               // input_video_filepath
          512,                // height_ui
          704,                // width_ui
          'text-to-video',    // mode
          Math.min(8.5, input.duration || 8), // duration_ui (coped to Space max of 8.5s)
          9,                  // ui_frames_to_use
          42,                 // seed_ui (must be >= 0)
          true,               // randomize_seed
          3,                  // ui_guidance_scale
          true                // improve_texture_flag
        ];
        break;
      }

      case 'image-to-video': {
        // Use handle_file() — the @gradio/client uploads the Blob and passes correct FileData
        // This is the same pattern used by bg-remover, upscale, restore, etc.
        const imageFileHandle = getFileHandle(input.image);

        const hfDuration = Math.min(8.5, Math.max(0.3, input.duration || 4));
        const loopPrompt = input.loop ? ' seamlessly looping, perfect loop' : '';
        let finalPrompt = (input.prompt || 'Animate this image') + loopPrompt;
        
        const cameraOpts = [];
        if (input.cameraPan && input.cameraPan !== 'none') cameraOpts.push(`camera pan ${input.cameraPan}`);
        if (input.cameraTilt && input.cameraTilt !== 'none') cameraOpts.push(`camera tilt ${input.cameraTilt}`);
        if (input.cameraZoom && input.cameraZoom !== 'none') cameraOpts.push(`camera zoom ${input.cameraZoom}`);
        if (input.cameraRoll && input.cameraRoll !== 'none') cameraOpts.push(`camera roll ${input.cameraRoll}`);
        if (cameraOpts.length > 0) {
            finalPrompt += `, cinematic camera movement: ${cameraOpts.join(', ')}`;
        }

        const isPortrait = input.aspectRatio === '9:16';
        const hfHeight = isPortrait ? 704 : 512;
        const hfWidth = isPortrait ? 512 : 704;

        args = [
          finalPrompt,        // prompt
          'worst quality, inconsistent motion, blurry, jittery, distorted', // negative_prompt
          imageFileHandle,    // input_image_filepath — handled by Gradio client
          "",                 // input_video_filepath (empty string for Gradio Textbox)
          hfHeight,           // height_ui
          hfWidth,            // width_ui
          'image-to-video',   // mode
          hfDuration,         // duration_ui (0.3–8.5s)
          9,                  // ui_frames_to_use
          42,                 // seed_ui
          true,               // randomize_seed
          1,                  // ui_guidance_scale
          true                // improve_texture_flag
        ];
        break;
      }


      case 'text-to-video-cog':
        // CogVideoX text-to-video
        args = [
          input.prompt,       // prompt
          null,               // image_input
          null,               // video_input
          0.8,                // video_strength
          -1,                 // seed_value
          false,              // scale_status
          false               // rife_status
        ];
        break;

      case 'bg-remover':
        args = [getFileHandle(input.image)];
        break;

      case 'lipsync':
        args = [
          getFileHandle(input.image),
          getFileHandle(input.audio),
          'wav2lip', // checkpoint
          0,         // no_smooth (Pad Top)
          10,        // resize_factor (Pad Bottom)
          0,         // pad_top (Pad Left)
          0,         // pad_bottom (Pad Right)
          1          // pad_left (Resize Factor)
        ];
        break;

      case 'tts':
        args = [
          input.prompt,       // text
          input.description,  // description
          false               // use_large
        ];
        break;

      case 'object-brush':
      case 'inpaint': {
        const imgHandle = getFileHandle(input.image);
        const maskHandle = input.mask ? getFileHandle(input.mask) : imgHandle;
        args = [
          imgHandle,
          maskHandle,
          input.prompt || 'Inpaint painted image region',
          'worst quality, blurry, distorted',
          42,
          true,
          30
        ];
        break;
      }

      case 'upscaler':
      case 'upscale':
        args = [getFileHandle(input.image), 4, 'RealESRGAN_x4plus', 0.5, false];
        break;

      case 'restoration':
      case 'restore':
        args = [getFileHandle(input.image), 0.5, true, true];
        break;

      case 'omni-gen': {
        // TencentARC/PhotoMaker-V2 API: /generate_image
        // Accepts reference images and generates high-consistency identity & style outputs
        const omniSlots = (input.slots && input.slots.filter(Boolean)) || [];
        const imgSources = omniSlots.length > 0
          ? omniSlots.slice(0, 5).map(s => s.preview || s)
          : [input.image].filter(Boolean);

        const validHandles = imgSources.map(getFileHandle).filter(Boolean);

        args = [
          validHandles,                                              // upload_images
          input.prompt || 'A high quality consistent photo',         // prompt
          'nsfw, lowres, bad quality, blurry, distorted',           // negative_prompt
          'Instagram (1:1)',                                         // aspect_ratio_name
          'Photographic (Default)',                                  // style_name
          20,                                                        // num_steps
          20,                                                        // style_strength_ratio
          1,                                                         // num_outputs
          5.0,                                                       // guidance_scale
          42,                                                        // seed
          false,                                                     // use_doodle
          null,                                                      // sketch_image
          0.7,                                                       // adapter_conditioning_scale
          0.8                                                        // adapter_conditioning_factor
        ];
        break;
      }

      default:
        return res.status(400).json({ error: `Unsupported type: ${type}` });
    }

    let result;
    try {
      result = await client.predict(spaceInfo.api, args);
    } catch (predictErr) {
      const msg = String(predictErr?.message || predictErr);
      console.error(`HF predict error [${spaceInfo.api}]:`, msg);
      if (type === 'omni-gen' && (msg.includes('GPU duration') || msg.includes('maximum allowed') || msg.includes('metadata') || msg.includes('401'))) {
        console.log('OmniGen space limited by ZeroGPU, falling back to PhotoMaker-V2...');
        try {
          const pmClient = await Client.connect('TencentARC/PhotoMaker-V2', connectOptions);
          const omniSlots = (input.slots && input.slots.filter(Boolean)) || [];
          const imgSources = omniSlots.length > 0
            ? omniSlots.slice(0, 3).map(s => s.preview || s)
            : [input.image].filter(Boolean);
          const validHandles = imgSources.map(getFileHandle).filter(Boolean);
          const pmArgs = [
            validHandles,
            input.prompt || 'A photo of a person',
            'nsfw, lowres, bad quality, blurry',
            'Instagram (1:1)',
            'Photographic (Default)',
            20,
            20,
            1,
            5.0,
            42,
            false,
            null,
            0.7,
            0.8
          ];
          result = await pmClient.predict('/generate_image', pmArgs);
          spaceInfo.space = 'TencentARC/PhotoMaker-V2';
        } catch (fallbackErr) {
          throw predictErr;
        }
      } else if (msg.includes('no endpoint matching') || msg.includes('fn_index')) {
        // Try fallback endpoints
        try {
          result = await client.predict('/generate_image', args);
        } catch (e1) {
          try {
            result = await client.predict('/predict', args);
          } catch (_) {
            result = await client.predict(0, args);
          }
        }
      } else {
        throw predictErr;
      }
    }

    // Normalize result to a URL
    const data = result?.data;
    let outputUrl = null;

    const resolveGradioUrl = (item, space) => {
      if (!item) return null;
      if (typeof item === 'string') {
        if (item.startsWith('http') || item.startsWith('data:')) return item;
        // bare file paths (gradio tmp paths for images/videos)
        if (item.match(/\.(mp4|webm|mov|gif|jpg|jpeg|png|webp)$/i)) {
          const normalizedSpace = space.replace('/', '-').toLowerCase();
          const cleanPath = item.startsWith('/') ? item : '/' + item;
          return `https://${normalizedSpace}.hf.space/file=${cleanPath}`;
        }
        if (item.includes('/') && item.length > 4) {
          const normalizedSpace = space.replace('/', '-').toLowerCase();
          const cleanPath = item.startsWith('/') ? item : '/' + item;
          return `https://${normalizedSpace}.hf.space/file=${cleanPath}`;
        }
        return null; // likely a label/status string, skip it
      }
      if (Array.isArray(item)) {
        for (const subItem of item) {
          const res = resolveGradioUrl(subItem, space);
          if (res) return res;
        }
        return null;
      }
      if (typeof item === 'object') {
        // Check most specific/reliable keys first
        if (item.url) return resolveGradioUrl(item.url, space);
        if (item.video) return resolveGradioUrl(item.video, space);
        if (item.path) return resolveGradioUrl(item.path, space);
        if (item.name) return resolveGradioUrl(item.name, space);
        if (item.file) return resolveGradioUrl(item.file, space);
        if (item.image) return resolveGradioUrl(item.image, space);
        if (item.value) return resolveGradioUrl(item.value, space);
        if (item.data) return resolveGradioUrl(item.data, space);
      }
      return null;
    };

    outputUrl = resolveGradioUrl(data, spaceInfo.space);

    if (!outputUrl) {
      return res.status(500).json({
        error: 'HuggingFace Space did not return a valid output URL',
        raw: JSON.stringify(data)
      });
    }

    return res.status(200).json({
      id: `hf-${Date.now()}`,
      status: 'succeeded',
      output: [outputUrl]
    });

  } catch (error) {
    console.error('HuggingFace generation error:', error);
    let errMsg = 'HuggingFace generation failed. The space may be sleeping or at capacity. Try again in a moment.';
    if (error) {
      if (typeof error === 'string') {
        errMsg = error;
      } else if (error.message) {
        errMsg = error.message;
      } else if (error.title) {
        errMsg = error.title;
      } else {
        try {
          errMsg = JSON.stringify(error);
        } catch (_) {
          errMsg = String(error);
        }
      }
    }
    return res.status(500).json({ error: errMsg });
  }
}
