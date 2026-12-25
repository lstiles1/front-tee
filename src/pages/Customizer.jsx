import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useSnapshot } from 'valtio';

import config from '../config/config';
import state from '../store';
import { download } from '../assets';
import { downloadCanvasToImage, reader } from '../config/helpers';
import { EditorTabs, FilterTabs, DecalTypes } from '../config/constants';
import { fadeAnimation, slideAnimation } from '../config/motion';
import { AIPicker, ColorPicker, CustomButton, FilePicker, Tab } from '../components';

const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
  const fileReader = new FileReader();
  fileReader.onloadend = () => resolve(fileReader.result);
  fileReader.onerror = () => reject(new Error('Failed to read image data'));
  fileReader.readAsDataURL(blob);
});

const imageUrlToDataUrl = async (imageUrl) => {
  const candidates = [];

  try {
    const parsed = new URL(imageUrl);
    if (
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
        throw new Error(`Failed to fetch generated image (${imageResponse.status})`);
      }
      const blob = await imageResponse.blob();
      return await blobToDataUrl(blob);
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error('Failed to load generated image');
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
      alert("Please enter a prompt to generate your design");
      return;
    }

    try {
      setGeneratingImg(true);

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 90000);

      const response = await fetch('https://chatgpt-42.p.rapidapi.com/texttoimage3', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-rapidapi-key': 'b97671c5fcmsh841af94efe540cep12c36ajsn6daeb8f681b7',
          'x-rapidapi-host': 'chatgpt-42.p.rapidapi.com',
        },
        body: JSON.stringify({
          text: prompt.trim(),
          width: 512,
          height: 512,
          steps: 1,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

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
      const imageUrl = data?.generated_image || generated?.url;
      const imageBase64 = generated?.b64_json;

      if (imageBase64) {
        handleDecals(type, imageBase64.startsWith('data:') ? imageBase64 : `data:image/png;base64,${imageBase64}`);
        setPrompt('');
        return;
      }

      if (!imageUrl) {
        throw new Error('No image was generated. Please try a different prompt.');
      }

      const dataUrl = await imageUrlToDataUrl(imageUrl);
      handleDecals(type, dataUrl);
      setPrompt('');
    } catch (error) {
      console.error('AI generation error:', error);

      let userMessage = error.message;
      if (error.name === 'AbortError') {
        userMessage = 'Request timed out. The AI service may be slow to respond. Please try again.';
      }

      alert(userMessage || 'An error occurred. Please try again.');
    } finally {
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
