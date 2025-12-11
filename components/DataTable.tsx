import React, { useRef, useState, useLayoutEffect, useMemo, useEffect } from 'react';
import { TicketRow } from '../types';
import { Filter, Check } from 'lucide-react';

interface DataTableProps {
  data: TicketRow[];
  highlightColumn?: string;
  comparisonView?: boolean;
}

const CATEGORY_ORDER = [
  '일일 제한 / 사용량 관련 문의',
  '기능 문의',
  '서비스 오류',
  '플랜 문의',
  '기타 문의(분류 불가)',
  '오디오 품질',
  '번역/오디오/비디오 문의',
  '번역/오디오/비디오 품질'
];

export const DataTable: React.FC<DataTableProps> = ({ data, highlightColumn, comparisonView = false }) => {
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const topScrollRef = useRef<HTMLDivElement>(null);
  const filterMenuRef = useRef<HTMLDivElement>(null);
  
  const [scrollWidth, setScrollWidth] = useState(0);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState<Set<string>>(new Set(CATEGORY_ORDER));

  // Measure scroll width
  useLayoutEffect(() => {
    const updateWidth = () => {
      if (tableContainerRef.current) {
        setScrollWidth(tableContainerRef.current.scrollWidth);
      }
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    if (tableContainerRef.current) observer.observe(tableContainerRef.current);
    return () => observer.disconnect();
  }, [data, comparisonView]);

  // Handle click outside filter menu
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (filterMenuRef.current && !filterMenuRef.current.contains(event.target as Node)) {
        setIsFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Sync scrollbars
  const handleTopScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (tableContainerRef.current) tableContainerRef.current.scrollLeft = e.currentTarget.scrollLeft;
  };
  const handleTableScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (topScrollRef.current) topScrollRef.current.scrollLeft = e.currentTarget.scrollLeft;
  };

  // Calculate counts for each category
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    data.forEach(row => {
      const c = row['Category'];
      if (c !== null && c !== undefined && c !== '') {
        const catStr = String(c);
        counts[catStr] = (counts[catStr] || 0) + 1;
      }
    });
    return counts;
  }, [data]);

  // Get unique categories from data
  const availableCategories = useMemo(() => {
    const cats = new Set<string>();
    data.forEach(row => {
       const c = row['Category'];
       if (typeof c === 'string' && c) cats.add(c);
    });
    // Add any from the predefined list that might not be in the data yet, or just stick to data
    // Let's stick to what's in the data + the predefined ones to ensure the filter list is complete
    const allCats = new Set([...Array.from(cats), ...CATEGORY_ORDER]);
    
    return Array.from(allCats).sort((a, b) => {
      const idxA = CATEGORY_ORDER.indexOf(a);
      const idxB = CATEGORY_ORDER.indexOf(b);
      // Sort by predefined order first, then alphabetical
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [data]);

  // Initialize selection when data loads
  useEffect(() => {
    if (data.length > 0) {
      // By default select all available categories
      setSelectedCategories(new Set(availableCategories));
    }
  }, [availableCategories.length]); // Dependency on length to trigger when categories change

  // Process data: Filter -> Sort
  const processedData = useMemo(() => {
    let result = [...data];

    // 1. Filter
    if (selectedCategories.size > 0) {
      result = result.filter(row => {
        // If row doesn't have a category (e.g. unprocessed), we show it if we are in "Select All" mode conceptually,
        // or maybe we treat empty as a category? For now, if it has a category, check it.
        // If it doesn't have a category, we usually show it unless we strictly filter.
        // However, the requirement is about filtering specifically by these categories.
        const cat = String(row['Category'] || '');
        if (!cat) return true; // Always show rows without category (e.g. before processing)
        return selectedCategories.has(cat);
      });
    }

    // 2. Sort
    result.sort((a, b) => {
      const catA = String(a['Category'] || '');
      const catB = String(b['Category'] || '');
      
      const idxA = CATEGORY_ORDER.indexOf(catA);
      const idxB = CATEGORY_ORDER.indexOf(catB);

      // Rows with known categories come first in defined order
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      
      // Known category comes before unknown/empty
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;

      // If both unknown/empty, keep original order (stable sort) or alphabetical
      return catA.localeCompare(catB);
    });

    return result;
  }, [data, selectedCategories]);

  const toggleCategory = (cat: string) => {
    const next = new Set(selectedCategories);
    if (next.has(cat)) next.delete(cat);
    else next.add(cat);
    setSelectedCategories(next);
  };

  const toggleAll = () => {
    if (selectedCategories.size === availableCategories.length) {
      setSelectedCategories(new Set());
    } else {
      setSelectedCategories(new Set(availableCategories));
    }
  };

  if (data.length === 0) return null;

  const allHeaders = Object.keys(data[0]);
  const targetColumns = ['Ticket description', 'Ticket description translated(KR)', 'Category'];
  
  const displayedHeaders = comparisonView
    ? allHeaders
        .filter(h => targetColumns.some(target => h.toLowerCase() === target.toLowerCase()))
        .sort((a, b) => {
          const idxA = targetColumns.findIndex(t => t.toLowerCase() === a.toLowerCase());
          const idxB = targetColumns.findIndex(t => t.toLowerCase() === b.toLowerCase());
          return idxA - idxB;
        })
    : allHeaders;

  return (
    <div className="bg-white">
      {/* Top Scrollbar Container */}
      <div 
        ref={topScrollRef}
        onScroll={handleTopScroll}
        className="overflow-x-auto border-t border-gray-100 bg-gray-50/50"
        style={{ height: '20px' }}
      >
        <div style={{ width: `${scrollWidth}px`, height: '1px' }} />
      </div>

      {/* Main Table Container */}
      <div 
        ref={tableContainerRef}
        onScroll={handleTableScroll} 
        className="overflow-x-auto border-t border-gray-100 bg-white"
        style={{ minHeight: '300px' }}
      >
        <table className="min-w-full divide-y divide-gray-200 table-fixed">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-16 sticky left-0 bg-gray-50 z-10">
                #
              </th>
              {displayedHeaders.map((header) => (
                <th 
                  key={header}
                  className={`px-6 py-3 text-left text-xs font-medium uppercase tracking-wider relative group ${
                    comparisonView ? 'w-1/3' : 'w-48'
                  } ${
                    header === highlightColumn ? 'text-blue-600 bg-blue-50' : 'text-gray-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span>{header}</span>
                    {header === 'Category' && (
                      <div className="relative" ref={filterMenuRef}>
                        <button
                          onClick={(e) => { e.stopPropagation(); setIsFilterOpen(!isFilterOpen); }}
                          className={`p-1 rounded hover:bg-gray-200 transition-colors ${
                            selectedCategories.size !== availableCategories.length ? 'text-blue-600 bg-blue-100' : 'text-gray-400 opacity-50 group-hover:opacity-100'
                          }`}
                        >
                          <Filter className="w-4 h-4" />
                        </button>
                        
                        {isFilterOpen && (
                          <div className="absolute right-0 mt-2 w-72 bg-white rounded-lg shadow-xl border border-gray-100 z-50 ring-1 ring-black ring-opacity-5 animate-in fade-in slide-in-from-top-2 duration-200">
                             <div className="p-3 border-b border-gray-100 bg-gray-50 rounded-t-lg">
                               <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Filter Categories</span>
                             </div>
                             <div className="p-2 space-y-1 max-h-80 overflow-y-auto">
                                <label className="flex items-center px-2 py-2 hover:bg-gray-50 rounded cursor-pointer select-none">
                                  <div className={`w-4 h-4 border rounded mr-3 flex items-center justify-center transition-colors ${
                                    selectedCategories.size === availableCategories.length 
                                      ? 'bg-blue-600 border-blue-600' 
                                      : 'border-gray-300'
                                  }`}>
                                    {selectedCategories.size === availableCategories.length && <Check className="w-3 h-3 text-white" />}
                                  </div>
                                  <input 
                                    type="checkbox" 
                                    className="hidden" 
                                    checked={selectedCategories.size === availableCategories.length} 
                                    onChange={toggleAll}
                                  />
                                  <span className="text-sm font-medium text-gray-900">모두 선택 (Select All)</span>
                                </label>
                                <div className="h-px bg-gray-100 my-1" />
                                {availableCategories.map(cat => (
                                  <label key={cat} className="flex items-center px-2 py-2 hover:bg-gray-50 rounded cursor-pointer select-none">
                                    <div className={`w-4 h-4 border rounded mr-3 flex items-center justify-center transition-colors ${
                                      selectedCategories.has(cat) 
                                        ? 'bg-blue-600 border-blue-600' 
                                        : 'border-gray-300'
                                    }`}>
                                      {selectedCategories.has(cat) && <Check className="w-3 h-3 text-white" />}
                                    </div>
                                    <input 
                                      type="checkbox" 
                                      className="hidden" 
                                      checked={selectedCategories.has(cat)} 
                                      onChange={() => toggleCategory(cat)}
                                    />
                                    <span className="text-sm text-gray-700 break-words w-56 flex justify-between items-center">
                                      <span>{cat}</span>
                                      <span className="text-gray-400 text-xs ml-1 bg-gray-50 px-1.5 py-0.5 rounded-full">
                                        {categoryCounts[cat] || 0}
                                      </span>
                                    </span>
                                  </label>
                                ))}
                             </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {processedData.slice(0, 100).map((row, idx) => (
              <tr key={idx} className="hover:bg-gray-50 transition-colors group">
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-400 align-top group-hover:text-gray-600 sticky left-0 bg-white group-hover:bg-gray-50">
                  {idx + 1}
                </td>
                {displayedHeaders.map((header) => (
                  <td 
                    key={`${idx}-${header}`} 
                    className={`px-6 py-4 text-sm align-top ${
                      header === highlightColumn 
                        ? 'text-gray-900 font-medium bg-blue-50/30' 
                        : 'text-gray-600'
                    }`}
                  >
                    {comparisonView ? (
                      <div className="whitespace-pre-wrap break-words w-full">
                        {String(row[header] || '')}
                      </div>
                    ) : (
                      <div className="max-w-xs md:max-w-sm lg:max-w-md xl:max-w-lg truncate" title={String(row[header])}>
                        {String(row[header] || '')}
                      </div>
                    )}
                  </td>
                ))}
              </tr>
            ))}
            {processedData.length === 0 && (
              <tr>
                <td colSpan={displayedHeaders.length + 1} className="px-6 py-12 text-center text-gray-400 text-sm">
                  No data matches the selected filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {processedData.length > 100 && (
        <div className="px-6 py-4 bg-gray-50 border-t text-sm text-gray-500 text-center">
          Showing first 100 rows of {processedData.length} total rows (Download to see full results)
        </div>
      )}
    </div>
  );
};
