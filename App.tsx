import React, { useState, useRef, useEffect } from 'react';
import { Upload, FileUp, Download, CheckCircle, AlertCircle, RefreshCw, FileType as FileIcon, Play, Columns, Table as TableIcon, ChevronDown } from 'lucide-react';
import { TicketRow, FileType } from './types';
import { parseFile, exportFile, getFileType } from './services/fileService';
import { processTickets } from './services/geminiService';
import { DataTable } from './components/DataTable';
import { Button } from './components/Button';

const TARGET_COLUMN = 'Ticket description';
const NEW_COLUMN_TRANSLATION = 'Ticket description translated(KR)';
const NEW_COLUMN_CATEGORY = 'Category';

function App() {
  const [data, setData] = useState<TicketRow[]>([]);
  const [fileName, setFileName] = useState<string>('');
  const [fileType, setFileType] = useState<FileType>(FileType.UNKNOWN);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isTranslated, setIsTranslated] = useState(false);
  const [isComparisonView, setIsComparisonView] = useState(false);
  const [isDownloadMenuOpen, setIsDownloadMenuOpen] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const downloadMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(event.target as Node)) {
        setIsDownloadMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setIsTranslated(false);
    setProgress(0);
    setData([]);
    setIsComparisonView(false);

    const type = getFileType(file.name);
    if (type === FileType.UNKNOWN) {
      setError("Unsupported file format. Please upload .csv or .xlsx files.");
      return;
    }

    setFileName(file.name);
    setFileType(type);

    try {
      const buffer = await file.arrayBuffer();
      const parsedData = await parseFile(buffer, type);
      
      if (parsedData.length === 0) {
        setError("The uploaded file is empty.");
        return;
      }

      const headers = Object.keys(parsedData[0]);
      const targetHeader = headers.find(h => h === TARGET_COLUMN) || headers.find(h => h.toLowerCase() === TARGET_COLUMN.toLowerCase());

      if (!targetHeader) {
        setError(`Could not find the required column "${TARGET_COLUMN}" in the uploaded file.`);
        return;
      }

      setData(parsedData);
    } catch (err) {
      console.error(err);
      setError("Failed to parse file. Please ensure it is a valid CSV or Excel file.");
    }
  };

  const handleStartProcessing = async () => {
    if (data.length === 0) return;
    
    setIsProcessing(true);
    setError(null);
    setProgress(0);

    const headers = Object.keys(data[0]);
    const targetKey = headers.find(h => h.toLowerCase() === TARGET_COLUMN.toLowerCase());
    
    if (!targetKey) {
      setError("Target column missing.");
      setIsProcessing(false);
      return;
    }

    try {
      const textsToProcess = data.map(row => String(row[targetKey] || ''));
      
      // Use the updated service which returns both translation and category
      const processedResults = await processTickets(textsToProcess, (completed, total) => {
        setProgress(Math.round((completed / total) * 100));
      });

      const newData = data.map((row, index) => {
        const orderedRow: TicketRow = {};
        // Copy existing columns
        headers.forEach(header => {
          orderedRow[header] = row[header];
          // Insert translation column right after description if we wanted, 
          // but for now we append them or follow specific order.
          // The requirement said: "맨 마지막 칼럼에 Category 칼럼이 생성" (Category column created at the very last).
          // And previously "Ticket description translated(KR)" was added.
          
          if (header === targetKey) {
             orderedRow[NEW_COLUMN_TRANSLATION] = processedResults[index].translation;
          }
        });
        
        // Ensure Category is at the end
        orderedRow[NEW_COLUMN_CATEGORY] = processedResults[index].category;
        
        return orderedRow;
      });

      setData(newData);
      setIsTranslated(true);
      setIsComparisonView(true);
    } catch (err) {
      console.error(err);
      setError("An error occurred during processing. Please try again.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownload = (type: FileType) => {
    if (data.length === 0) return;
    exportFile(data, fileName, type);
    setIsDownloadMenuOpen(false);
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-20">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-blue-600 p-2 rounded-lg">
              <RefreshCw className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-xl font-bold text-gray-900">QA Ticket Translator</h1>
          </div>
          <div className="flex items-center gap-4">
            {isTranslated && (
               <span className="flex items-center text-sm text-green-600 bg-green-50 px-3 py-1 rounded-full font-medium">
                 <CheckCircle className="w-4 h-4 mr-1.5" />
                 Processing Complete
               </span>
            )}
            
            {/* Action Buttons */}
            {data.length > 0 && !isTranslated && (
              <Button 
                variant="primary" 
                onClick={handleStartProcessing}
                isLoading={isProcessing}
                icon={<Play className="w-4 h-4" />}
                disabled={isProcessing}
              >
                {isProcessing ? `Processing ${progress}%` : 'Start Processing'}
              </Button>
            )}

            {isTranslated && (
              <div className="relative" ref={downloadMenuRef}>
                 <Button 
                    variant="primary" 
                    onClick={() => setIsDownloadMenuOpen(!isDownloadMenuOpen)}
                    icon={<Download className="w-4 h-4"/>}
                    className="pr-3 flex items-center"
                  >
                    Download Result
                    <ChevronDown className={`w-4 h-4 ml-2 transition-transform duration-200 ${isDownloadMenuOpen ? 'rotate-180' : ''}`} />
                  </Button>
                  
                  {isDownloadMenuOpen && (
                    <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-xl py-2 border border-gray-100 z-50 ring-1 ring-black ring-opacity-5 animate-in fade-in slide-in-from-top-2 duration-200">
                      <div className="px-4 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wider">
                        Select Format
                      </div>
                      <button
                        onClick={() => handleDownload(FileType.XLSX)}
                        className="w-full text-left px-4 py-3 text-sm text-gray-700 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-3 transition-colors"
                      >
                        <div className="p-1.5 bg-green-100 rounded text-green-700">
                          <FileIcon className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="font-medium">Excel Workbook</p>
                          <p className="text-xs text-gray-500">.xlsx format</p>
                        </div>
                      </button>
                      <button
                        onClick={() => handleDownload(FileType.CSV)}
                        className="w-full text-left px-4 py-3 text-sm text-gray-700 hover:bg-blue-50 hover:text-blue-700 flex items-center gap-3 transition-colors"
                      >
                        <div className="p-1.5 bg-gray-100 rounded text-gray-700">
                          <TableIcon className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="font-medium">CSV File</p>
                          <p className="text-xs text-gray-500">.csv format</p>
                        </div>
                      </button>
                    </div>
                  )}
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-md p-4 flex items-start">
            <AlertCircle className="w-5 h-5 text-red-500 mr-3 mt-0.5" />
            <p className="text-red-700 text-sm">{error}</p>
          </div>
        )}

        {data.length === 0 && (
          <div className="max-w-xl mx-auto mt-12">
            <div 
              onClick={triggerFileInput}
              className="border-2 border-dashed border-gray-300 rounded-xl p-12 text-center hover:border-blue-500 hover:bg-blue-50/50 transition-all cursor-pointer group"
            >
              <input 
                type="file" 
                ref={fileInputRef}
                onChange={handleFileUpload}
                accept=".csv, .xlsx"
                className="hidden" 
              />
              <div className="bg-blue-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 group-hover:scale-110 transition-transform">
                <FileUp className="w-8 h-8 text-blue-600" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Upload your Ticket Data</h3>
              <p className="text-gray-500 mb-6">Support for .csv and .xlsx files</p>
              <Button variant="secondary" onClick={(e) => { e.stopPropagation(); triggerFileInput(); }}>
                Browse Files
              </Button>
            </div>
            
            <div className="mt-8">
               <h4 className="text-sm font-medium text-gray-500 uppercase tracking-wider mb-3">Expected Format</h4>
               <div className="bg-white border rounded-lg p-4 text-sm text-gray-600 shadow-sm">
                 <p className="mb-2">The file must contain a header row with the following column:</p>
                 <ul className="list-disc list-inside space-y-1 ml-2 font-mono text-xs bg-gray-50 p-2 rounded">
                   <li>Ticket description</li>
                 </ul>
               </div>
            </div>
          </div>
        )}

        {data.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                 <div className="bg-white border p-2 rounded shadow-sm">
                    <FileIcon className="w-6 h-6 text-gray-500" />
                 </div>
                 <div>
                   <h2 className="text-lg font-medium text-gray-900">{fileName}</h2>
                   <p className="text-sm text-gray-500">{data.length} records found</p>
                 </div>
              </div>
              <Button variant="outline" onClick={() => { setData([]); setIsTranslated(false); setFileName(''); }}>
                Upload Different File
              </Button>
            </div>

            {isProcessing && (
              <div className="w-full bg-gray-200 rounded-full h-2.5 mb-4 overflow-hidden">
                <div 
                  className="bg-blue-600 h-2.5 rounded-full transition-all duration-300 ease-out" 
                  style={{ width: `${progress}%` }}
                ></div>
              </div>
            )}

            <div className="bg-white rounded-lg shadow-sm border border-gray-200">
               <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center bg-gray-50/50">
                 <h3 className="font-medium text-gray-900">
                   {isTranslated && isComparisonView ? 'Translation Comparison' : 'Data Preview'}
                 </h3>
                 <div className="flex items-center gap-2">
                   <button 
                    onClick={() => setIsComparisonView(!isComparisonView)}
                    className={`text-xs flex items-center gap-1.5 px-3 py-1.5 rounded-md border transition-colors ${
                      isComparisonView 
                        ? 'bg-blue-50 text-blue-700 border-blue-200' 
                        : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'
                    }`}
                   >
                     {isComparisonView ? (
                        <>
                          <TableIcon className="w-3.5 h-3.5" />
                          Show All Columns
                        </>
                     ) : (
                        <>
                          <Columns className="w-3.5 h-3.5" />
                          Hide Other Columns
                        </>
                     )}
                   </button>
                   <span className="text-xs text-gray-400">|</span>
                   <span className="text-xs text-gray-500">
                      {isTranslated ? 'Original & Translated' : 'Original Data'}
                   </span>
                 </div>
               </div>
               <div className="p-0">
                  <DataTable 
                    data={data} 
                    highlightColumn={isTranslated ? NEW_COLUMN_TRANSLATION : TARGET_COLUMN} 
                    comparisonView={isComparisonView}
                  />
               </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;