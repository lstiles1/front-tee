import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useSnapshot } from 'valtio';

import config from '../config/config';
import state from '../store';
import { download } from '../assets';
import { downloadCanvasToImage, reader } from '../config/helpers';
import { EditorTabs, FilterTabs, DecalTypes } from '../config/constants';
import { fadeAnimation, slideAnimation } from '../config/motion';
import { IMAGE_SOURCE } from '../config/imageSource';
import { AIPicker, ColorPicker, CustomButton, FilePicker, Tab } from '../components';

const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
  const fileReader = new FileReader();
  fileReader.onloadend = () => resolve(fileReader.result);
  fileReader.onerror = () => reject(new Error('Failed to read image data'));
  fileReader.readAsDataURL(blob);
});

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);

const imageUrlToDataUrl = async (imageUrl) => {
  const candidates = [];

  try {
    const parsed = new URL(imageUrl);
    if (
      parsed.hostname === 'generated.aiartlab.app' ||
      parsed.hostname === 'prlabsapi.com' ||
      parsed.hostname === 'storage-prlabs.s3.eu-north-1.amazonaws.com'
    ) {
      candidates.push(`/ai-image-proxy?url=${encodeURIComponent(imageUrl)}`);
    }
  } catch {
    // Keep the original URL if it cannot be parsed.
  }

  candidates.push(imageUrl);

  let lastError;
  for (const candidate of candidates) {
    try {
      const imageResponse = await fetch(candidate);
      if (!imageResponse.ok) {
        throw new Error(`Failed to fetch image (${imageResponse.status})`);
      }
      const blob = await imageResponse.blob();
      return blobToDataUrl(blob);
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error('Failed to load image');
};

const generateTextToImage = async (prompt, signal) => {
  const params = new URLSearchParams({
    prompt,
    batch_size: '1',
  });

  const response = await fetch(`https://text-to-image7.p.rapidapi.com/?${params.toString()}`, {
    method: 'GET',
    headers: {
      'x-rapidapi-key': 'b97671c5fcmsh841af94efe540cep12c36ajsn6daeb8f681b7',
      'x-rapidapi-host': 'text-to-image7.p.rapidapi.com',
    },
    signal,
  });

  const data = await response.json();

  if (!response.ok) {
    const errorMessage =
      data?.message ||
      data?.error?.message ||
      (response.status === 429
        ? 'Too many requests. Please wait a moment and try again.'
        : 'Failed to generate image. Please try again.');
    throw new Error(errorMessage);
  }

  if (data?.error?.message) {
    throw new Error(data.error.message);
  }

  const generated = data?.data?.[0];
  if (generated?.b64_json) {
    return generated.b64_json.startsWith('data:')
      ? generated.b64_json
      : `data:image/png;base64,${generated.b64_json}`;
  }

  if (!generated?.url) {
    throw new Error('No image was generated. Please try a different prompt.');
  }

  return imageUrlToDataUrl(generated.url);
};

const searchWikimediaImage = async (query, signal) => {
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: `${query} filetype:bitmap`,
    gsrnamespace: '6',
    gsrlimit: '8',
    prop: 'imageinfo',
    iiprop: 'url|mime',
    iiurlwidth: '1024',
    format: 'json',
    origin: '*',
  });

  const response = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`, {
    signal,
  });
  const data = await response.json();

  if (!response.ok || data?.error?.info) {
    throw new Error(data?.error?.info || 'Image search failed. Please try again.');
  }

  const pages = Object.values(data?.query?.pages || {});
  for (const page of pages) {
    const info = page?.imageinfo?.[0];
    if (info && ALLOWED_IMAGE_TYPES.has(info.mime) && (info.thumburl || info.url)) {
      return info.thumburl || info.url;
    }
  }

  throw new Error('No matching image found. Try a different search.');
};

const Customizer = () => {
  const snap = useSnapshot(state);

  const [file, setFile] = useState('');

  const [prompt, setPrompt] = useState('');
  const [generatingImg, setGeneratingImg] = useState(false);

  const [activeEditorTab, setActiveEditorTab] = useState("");
  const [activeFilterTab, setActiveFilterTab] = useState({
    logoShirt: false,
    stylishShirt: false,
  });

  // show tab content depending on the activeTab
  const generateTabContent = () => {
    switch (activeEditorTab) {
      case "colorpicker":
        return <ColorPicker />;
      case "filepicker":
        return (
          <FilePicker
            file={file}
            setFile={setFile}
            readFile={readFile}
          />
        );
      case "aipicker":
        return (
          <AIPicker
            prompt={prompt}
            setPrompt={setPrompt}
            generatingImg={generatingImg}
            handleSubmit={handleSubmit}
          />
        );
      default:
        return null;
    }
  };

  const handleSubmit = async (type) => {
    if (!prompt.trim()) {
      alert(IMAGE_SOURCE === 'text-to-image7'
        ? "Please enter a prompt to generate your design"
        : "Please enter a search to find a design");
      return;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), IMAGE_SOURCE === 'text-to-image7' ? 70000 : 20000);

    try {
      setGeneratingImg(true);

      const dataUrl = IMAGE_SOURCE === 'text-to-image7'
        ? await generateTextToImage(prompt.trim(), controller.signal)
        : await imageUrlToDataUrl(await searchWikimediaImage(prompt.trim(), controller.signal));

      handleDecals(type, dataUrl);
      setPrompt('');
    } catch (error) {
      console.error('Image search error:', error);

      let userMessage = error.message;
      if (error.name === 'AbortError') {
        userMessage = IMAGE_SOURCE === 'text-to-image7'
          ? 'Request timed out. The AI service may be slow to respond. Please try again.'
          : 'Image search timed out. Please try again.';
      }

      alert(userMessage || 'An error occurred. Please try again.');
    } finally {
      clearTimeout(timeoutId);
      setGeneratingImg(false);
      setActiveEditorTab("");
    }
  };

  const handleDecals = (type, result) => {
    const decalType = DecalTypes[type];

    state[decalType.stateProperty] = result;

    if (!activeFilterTab[decalType.filterTab]) {
      handleActiveFilterTab(decalType.filterTab);
    }
  };

  const handleActiveFilterTab = (tabName) => {
    switch (tabName) {
      case "logoShirt":
        state.isLogoTexture = !activeFilterTab[tabName];
        break;
      case "stylishShirt":
        state.isFullTexture = !activeFilterTab[tabName];
        break;
      default:
        state.isLogoTexture = false;
        state.isFullTexture = false;
        break;
    }

    // after setting the state, activeFilterTab is updated
    setActiveFilterTab((prevState) => {
      return {
        ...prevState,
        [tabName]: !prevState[tabName],
      };
    });
  };

  const readFile = (type) => {
    reader(file).then((result) => {
      handleDecals(type, result);
      setActiveEditorTab("");
    });
  };

  return (
    <AnimatePresence>
      {!snap.intro && (
        <>
          <motion.div
            key="custom"
            className="absolute top-0 left-0 z-10"
            {...slideAnimation('left')}
          >
            <div className="flex items-center min-h-screen">
              <div className="editortabs-container tabs">
                {EditorTabs.map((tab) => (
                  <Tab
                    key={tab.name}
                    tab={tab}
                    handleClick={() => setActiveEditorTab(tab.name)}
                  />
                ))}

                {generateTabContent()}
              </div>
            </div>
          </motion.div>

          <motion.div
            className="absolute z-10 top-5 right-5"
            {...fadeAnimation}
          >
            <CustomButton
              type="filled"
              title="← Back to Home"
              handleClick={() => (state.intro = true)}
              customStyles="w-fit px-5 py-2.5 font-bold text-sm shadow-lg"
            />
          </motion.div>

          <motion.div
            className="filtertabs-container"
            {...slideAnimation("up")}
          >
            {FilterTabs.map((tab) => (
              <div key={tab.name} className="flex items-center space-x-2">
                <Tab
                  tab={tab}
                  isFilterTab
                  isActiveTab={activeFilterTab[tab.name]}
                  handleClick={() => handleActiveFilterTab(tab.name)}
                />
                {tab.name === "stylishShirt" && (
                  <button 
                    className="download-btn group relative" 
                    onClick={downloadCanvasToImage}
                    aria-label="Download design"
                    title="Download your design"
                  >
                    <img
                      src={download}
                      alt="download_image"
                      className="w-3/5 h-3/5 object-contain transition-transform duration-300 group-hover:scale-110"
                    />
                    <span className="absolute -top-10 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-xs px-2 py-1 rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
                      Download
                    </span>
                  </button>
                )}
              </div>
            ))}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default Customizer;
