import React, { useState, useEffect, useRef } from 'react';
import { Upload, Image as ImageIcon, Loader2, Download, AlertCircle, Key, Brush } from 'lucide-react';
import { GoogleGenAI } from '@google/genai';

declare global {
  interface Window {
    aistudio?: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}

export default function App() {
  const [apiKeySelected, setApiKeySelected] = useState<boolean>(false);
  const [isCheckingKey, setIsCheckingKey] = useState<boolean>(true);

  useEffect(() => {
    checkApiKey();
  }, []);

  const checkApiKey = async () => {
    try {
      if (window.aistudio && window.aistudio.hasSelectedApiKey) {
        const hasKey = await window.aistudio.hasSelectedApiKey();
        setApiKeySelected(hasKey);
      } else {
        // Fallback if not in AI Studio environment
        setApiKeySelected(true);
      }
    } catch (e) {
      console.error("Error checking API key:", e);
      setApiKeySelected(false);
    } finally {
      setIsCheckingKey(false);
    }
  };

  const handleSelectKey = async () => {
    try {
      if (window.aistudio && window.aistudio.openSelectKey) {
        await window.aistudio.openSelectKey();
        // Assume success to mitigate race condition
        setApiKeySelected(true);
      }
    } catch (e: any) {
      console.error("Error selecting API key:", e);
      if (e?.message?.includes("Requested entity was not found")) {
        setApiKeySelected(false);
      }
    }
  };

  if (isCheckingKey) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-zinc-400 animate-spin" />
      </div>
    );
  }

  if (!apiKeySelected) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center shadow-2xl">
          <div className="w-16 h-16 bg-zinc-800 rounded-full flex items-center justify-center mx-auto mb-6">
            <Key className="w-8 h-8 text-zinc-300" />
          </div>
          <h1 className="text-2xl font-semibold text-white mb-3">API Key Required</h1>
          <p className="text-zinc-400 mb-8 leading-relaxed">
            This application uses the Gemini 3.1 Flash Image model for high-quality upscaling, which requires a paid Google Cloud API key.
          </p>
          <button
            onClick={handleSelectKey}
            className="w-full bg-white text-black hover:bg-zinc-200 font-medium py-3 px-4 rounded-xl transition-colors duration-200"
          >
            Select API Key
          </button>
          <p className="mt-6 text-xs text-zinc-500">
            <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noreferrer" className="underline hover:text-zinc-400">
              Learn more about billing
            </a>
          </p>
        </div>
      </div>
    );
  }

  return <MainApp />;
}

function MainApp() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [quality, setQuality] = useState<"1K" | "2K" | "4K">("2K");
  const [isProcessing, setIsProcessing] = useState(false);
  const [resultImage, setResultImage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [brushSize, setBrushSize] = useState(40);
  const [hasMask, setHasMask] = useState(false);
  const [imageDimensions, setImageDimensions] = useState({ width: 0, height: 0 });
  const [isHoveringCanvas, setIsHoveringCanvas] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const isDrawingRef = useRef(false);
  const lastPos = useRef<{x: number, y: number} | null>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      processFile(file);
    }
  };

  const processFile = (file: File) => {
    setSelectedFile(file);
    setResultImage(null);
    setError(null);
    setHasMask(false);
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      setPreviewUrl(dataUrl);
      
      const img = new Image();
      img.onload = () => {
        setImageDimensions({ width: img.width, height: img.height });
        if (canvasRef.current) {
          const ctx = canvasRef.current.getContext('2d');
          ctx?.clearRect(0, 0, img.width, img.height);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const getMousePos = (e: React.MouseEvent | MouseEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  };

  const startDrawing = (e: React.MouseEvent) => {
    isDrawingRef.current = true;
    const pos = getMousePos(e);
    lastPos.current = pos;
    draw(e);
  };

  const stopDrawing = () => {
    isDrawingRef.current = false;
    lastPos.current = null;
  };

  const draw = (e: React.MouseEvent | MouseEvent) => {
    if (!isDrawingRef.current || !lastPos.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const pos = getMousePos(e);
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;

    ctx.lineWidth = brushSize * scaleX;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.6)';

    ctx.beginPath();
    ctx.moveTo(lastPos.current.x, lastPos.current.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();

    lastPos.current = pos;
    setHasMask(true);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (cursorRef.current) {
      cursorRef.current.style.left = `${e.clientX}px`;
      cursorRef.current.style.top = `${e.clientY}px`;
    }
    if (isDrawingRef.current) {
      draw(e);
    }
  };

  const clearMask = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      setHasMask(false);
    }
  };

  const getMaskBase64 = () => {
    const canvas = canvasRef.current;
    if (!canvas) return null;

    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = canvas.width;
    maskCanvas.height = canvas.height;
    const ctx = maskCanvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, maskCanvas.width, maskCanvas.height);
    ctx.drawImage(canvas, 0, 0);

    const imageData = ctx.getImageData(0, 0, maskCanvas.width, maskCanvas.height);
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 0) {
        data[i] = 255;
        data[i + 1] = 255;
        data[i + 2] = 255;
        data[i + 3] = 255;
      }
    }
    ctx.putImageData(imageData, 0, 0);

    return maskCanvas.toDataURL('image/png').split(',')[1];
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const base64String = reader.result as string;
        const base64Data = base64String.split(',')[1];
        resolve(base64Data);
      };
      reader.onerror = (error) => reject(error);
    });
  };

  const handleProcess = async () => {
    if (!selectedFile) return;

    setIsProcessing(true);
    setError(null);

    try {
      const base64Data = await fileToBase64(selectedFile);
      
      const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
      
      if (!apiKey) {
        throw new Error("API key not found. Please ensure you have selected a valid API key.");
      }

      const ai = new GoogleGenAI({ apiKey });

      const parts: any[] = [
        {
          inlineData: {
            data: base64Data,
            mimeType: selectedFile.type,
          },
        }
      ];

      if (hasMask) {
        const maskBase64 = getMaskBase64();
        if (maskBase64) {
          parts.push({
            inlineData: {
              data: maskBase64,
              mimeType: 'image/png',
            }
          });
          parts.push({
            text: 'The second image is a black and white mask. Remove the watermark, text, or logo from the areas indicated by white in the mask. Upscale and enhance the image quality, preserving the original subject and composition.'
          });
        }
      } else {
        parts.push({
          text: 'Remove any watermarks, text overlays, or logos from this image. Upscale and enhance the image quality, preserving the original subject and composition.'
        });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-image-preview',
        contents: { parts },
        config: {
          imageConfig: {
            imageSize: quality
          }
        },
      });

      let foundImage = false;
      if (response.candidates && response.candidates[0]?.content?.parts) {
        for (const part of response.candidates[0].content.parts) {
          if (part.inlineData) {
            const resultBase64 = part.inlineData.data;
            setResultImage(`data:image/png;base64,${resultBase64}`);
            foundImage = true;
            break;
          }
        }
      }

      if (!foundImage) {
        throw new Error("No image was returned by the model. It might have returned text instead.");
      }

    } catch (err: any) {
      console.error("Processing error:", err);
      setError(err.message || "An error occurred while processing the image.");
      
      if (err.message?.includes("Requested entity was not found")) {
        if (window.aistudio && window.aistudio.openSelectKey) {
          setError("API Key session expired or invalid. Please refresh the page to select your key again.");
        }
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownload = () => {
    if (resultImage) {
      const a = document.createElement('a');
      a.href = resultImage;
      a.download = `upscaled-${quality}-${selectedFile?.name || 'image.png'}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans selection:bg-zinc-800">
      <div className="max-w-5xl mx-auto px-6 py-12">
        <header className="mb-12 text-center">
          <h1 className="text-4xl md:text-5xl font-semibold tracking-tight text-white mb-4">
            Clean & Upscale
          </h1>
          <p className="text-zinc-400 text-lg max-w-2xl mx-auto">
            Remove watermarks and enhance your images up to 4K resolution using Gemini 3.1 Flash.
          </p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6">
              <h2 className="text-sm font-medium text-zinc-400 uppercase tracking-wider mb-4">
                1. Upload Image
              </h2>
              
              <div 
                className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer
                  ${previewUrl ? 'border-zinc-700 bg-zinc-800/50' : 'border-zinc-800 hover:border-zinc-600 hover:bg-zinc-800/30'}`}
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
              >
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleFileSelect} 
                  accept="image/*" 
                  className="hidden" 
                />
                
                {previewUrl ? (
                  <div className="space-y-4">
                    <div className="w-16 h-16 bg-zinc-800 rounded-full flex items-center justify-center mx-auto">
                      <ImageIcon className="w-8 h-8 text-zinc-300" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white truncate px-4">{selectedFile?.name}</p>
                      <p className="text-xs text-zinc-500 mt-1">Click or drag to replace</p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="w-16 h-16 bg-zinc-800 rounded-full flex items-center justify-center mx-auto">
                      <Upload className="w-8 h-8 text-zinc-300" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">Click to upload</p>
                      <p className="text-xs text-zinc-500 mt-1">or drag and drop an image</p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {previewUrl && !resultImage && (
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 transition-opacity duration-300">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-sm font-medium text-zinc-400 uppercase tracking-wider flex items-center gap-2">
                    <Brush className="w-4 h-4" />
                    2. Brush Tool
                  </h2>
                  {hasMask && (
                    <button onClick={clearMask} className="text-xs text-red-400 hover:text-red-300 font-medium px-2 py-1 rounded hover:bg-red-400/10 transition-colors">
                      Clear Mask
                    </button>
                  )}
                </div>
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-zinc-400">Brush Size</span>
                    <span className="text-white">{brushSize}px</span>
                  </div>
                  <input
                    type="range"
                    min="5"
                    max="100"
                    value={brushSize}
                    onChange={(e) => setBrushSize(parseInt(e.target.value))}
                    className="w-full accent-white"
                  />
                  <p className="text-xs text-zinc-500">
                    Draw over the watermark to help the AI identify what to remove.
                  </p>
                </div>
              </div>
            )}

            <div className={`bg-zinc-900 border border-zinc-800 rounded-2xl p-6 transition-opacity duration-300 ${!previewUrl ? 'opacity-50 pointer-events-none' : ''}`}>
              <h2 className="text-sm font-medium text-zinc-400 uppercase tracking-wider mb-4">
                3. Select Quality
              </h2>
              <div className="grid grid-cols-3 gap-3">
                {(['1K', '2K', '4K'] as const).map((q) => (
                  <button
                    key={q}
                    onClick={() => setQuality(q)}
                    className={`py-3 rounded-xl text-sm font-medium transition-colors border
                      ${quality === q 
                        ? 'bg-white text-black border-white' 
                        : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:border-zinc-600 hover:text-white'}`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={handleProcess}
              disabled={!previewUrl || isProcessing}
              className={`w-full py-4 rounded-xl font-medium flex items-center justify-center space-x-2 transition-all
                ${!previewUrl 
                  ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed' 
                  : isProcessing 
                    ? 'bg-zinc-800 text-white cursor-wait' 
                    : 'bg-white text-black hover:bg-zinc-200 shadow-[0_0_20px_rgba(255,255,255,0.1)] hover:shadow-[0_0_25px_rgba(255,255,255,0.2)]'}`}
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Processing...</span>
                </>
              ) : (
                <span>Clean & Upscale</span>
              )}
            </button>

            {error && (
              <div className="bg-red-950/50 border border-red-900/50 rounded-xl p-4 flex items-start space-x-3 text-red-400 text-sm">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <p>{error}</p>
              </div>
            )}
          </div>

          <div className="lg:col-span-8">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 h-full min-h-[500px] flex flex-col">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-sm font-medium text-zinc-400 uppercase tracking-wider">
                  Result
                </h2>
                {resultImage && (
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => setResultImage(null)}
                      className="text-sm text-zinc-400 hover:text-white transition-colors px-3 py-1.5"
                    >
                      Edit Again
                    </button>
                    <button
                      onClick={handleDownload}
                      className="flex items-center space-x-2 text-sm text-zinc-300 hover:text-white transition-colors bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5 rounded-lg"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="flex-1 relative rounded-xl overflow-hidden bg-zinc-950 border border-zinc-800 flex items-center justify-center">
                {isProcessing ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950/80 backdrop-blur-sm z-10">
                    <Loader2 className="w-10 h-10 text-white animate-spin mb-4" />
                    <p className="text-zinc-300 font-medium animate-pulse">Enhancing image...</p>
                    <p className="text-zinc-500 text-sm mt-2">This may take a few moments</p>
                  </div>
                ) : null}

                {isHoveringCanvas && !resultImage && previewUrl && (
                  <div
                    ref={cursorRef}
                    className="fixed rounded-full border-2 border-white bg-red-500/30 pointer-events-none z-50 transform -translate-x-1/2 -translate-y-1/2"
                    style={{
                      width: brushSize,
                      height: brushSize,
                    }}
                  />
                )}

                {resultImage ? (
                  <img 
                    src={resultImage} 
                    alt="Processed result" 
                    className="w-full h-full object-contain"
                    referrerPolicy="no-referrer"
                  />
                ) : previewUrl ? (
                  <div
                    className="relative flex items-center justify-center w-full h-full overflow-hidden cursor-none"
                    onMouseEnter={() => setIsHoveringCanvas(true)}
                    onMouseLeave={() => {
                      setIsHoveringCanvas(false);
                      stopDrawing();
                    }}
                    onMouseMove={handleMouseMove}
                    onMouseDown={startDrawing}
                    onMouseUp={stopDrawing}
                  >
                    <div
                      className="relative"
                      style={{
                        aspectRatio: imageDimensions.width && imageDimensions.height ? `${imageDimensions.width}/${imageDimensions.height}` : 'auto',
                        maxWidth: '100%',
                        maxHeight: '100%'
                      }}
                    >
                      <img
                        src={previewUrl}
                        alt="Original preview"
                        className="w-full h-full object-contain block pointer-events-none"
                        draggable={false}
                        referrerPolicy="no-referrer"
                      />
                      <canvas
                        ref={canvasRef}
                        width={imageDimensions.width}
                        height={imageDimensions.height}
                        className="absolute inset-0 w-full h-full touch-none"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="text-zinc-600 flex flex-col items-center">
                    <ImageIcon className="w-12 h-12 mb-3 opacity-20" />
                    <p className="text-sm">No image selected</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
