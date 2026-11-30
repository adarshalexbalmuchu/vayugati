/**
 * Hindi for the words of the Jharkhand map's controls and headings: English on the left exactly as shown, Hindi on the right.
 * Read and correct it here; nothing else holds the Hindi.
 *
 * Not translated, on purpose: sources and their names, the long notes on layers, quotations from district websites, place names other
 * than the 24 districts, the assistant's chat, and the downloaded files. Those stay as published.
 */
export const DISTRICTS_HI: Record<string, string> = {
  Bokaro: 'बोकारो', Chatra: 'चतरा', Deoghar: 'देवघर', Dhanbad: 'धनबाद', Dumka: 'दुमका', Garhwa: 'गढ़वा', Giridih: 'गिरिडीह', Godda: 'गोड्डा',
  Gumla: 'गुमला', Hazaribagh: 'हज़ारीबाग', Jamtara: 'जामताड़ा', Khunti: 'खूंटी', Kodarma: 'कोडरमा', Latehar: 'लातेहार', Lohardaga: 'लोहरदगा',
  Pakur: 'पाकुड़', Pakaur: 'पाकुड़', Palamu: 'पलामू', 'Pashchimi Singhbhum': 'पश्चिमी सिंहभूम', 'Purbi Singhbhum': 'पूर्वी सिंहभूम', Ramgarh: 'रामगढ़',
  Ranchi: 'राँची', Sahibganj: 'साहिबगंज', 'Saraikela-Kharsawan': 'सरायकेला-खरसावाँ', 'Saraikela-Kharsawab': 'सरायकेला-खरसावाँ', Simdega: 'सिमडेगा',
}

export const HI: Record<string, string> = {
  // header, left panel, phone bar
  Jharkhand: 'झारखंड', 'Whole Jharkhand': 'पूरा झारखंड', '2D': '2D', Tilt: 'तिरछा', '3D': '3D', Compare: 'तुलना', 'Ask the map': 'नक्शे से पूछें', Ask: 'पूछें',
  Export: 'डाउनलोड', Sources: 'स्रोत', Hide: 'छिपाएँ', Show: 'दिखाएँ', Area: 'क्षेत्र', Layers: 'परतें', 'Map layers': 'नक्शे की परतें', 'Draw an area': 'क्षेत्र बनाएँ',
  Circle: 'गोला', Box: 'चौकोर', Free: 'हाथ से', 'Plan monitors': 'मॉनिटर की योजना', 'Save map picture': 'नक्शे की तस्वीर सहेजें', Defaults: 'शुरुआती', 'All off': 'सब बंद',
  'Order and opacity': 'क्रम और गाढ़ापन', Legend: 'संकेत', Details: 'विवरण', 'Close panels': 'पैनल बंद करें', 'Show panels': 'पैनल दिखाएँ',
  'Drag from the middle outwards: the circle opens in 3D with what is inside it. Click for the facts at a point.': 'बीच से बाहर की ओर खींचें: गोला 3D में खुलेगा, भीतर की चीज़ों के साथ। किसी बिंदु की जानकारी के लिए क्लिक करें।',
  'Drag from corner to corner. Click for the facts at a point.': 'एक कोने से दूसरे कोने तक खींचें। किसी बिंदु की जानकारी के लिए क्लिक करें।',
  'Draw round the area in one stroke. Click for the facts at a point.': 'क्षेत्र के चारों ओर एक बार में रेखा खींचें। किसी बिंदु की जानकारी के लिए क्लिक करें।',
  'Drag from the middle outwards: the circle opens in 3D with what is inside it. Tap for the facts at a point.': 'बीच से बाहर की ओर खींचें: गोला 3D में खुलेगा, भीतर की चीज़ों के साथ। किसी बिंदु की जानकारी के लिए टैप करें।',
  'Drag from corner to corner. Tap for the facts at a point.': 'एक कोने से दूसरे कोने तक खींचें। किसी बिंदु की जानकारी के लिए टैप करें।',
  'Draw round the area in one stroke. Tap for the facts at a point.': 'क्षेत्र के चारों ओर एक बार में रेखा खींचें। किसी बिंदु की जानकारी के लिए टैप करें।',

  // layer groups
  Boundaries: 'सीमाएँ', 'Imagery and terrain': 'उपग्रह चित्र और भू-आकृति', Nature: 'प्रकृति', 'Change over time': 'समय के साथ बदलाव', 'Fire, air and rain': 'आग, हवा और वर्षा',
  'Rivers and water': 'नदियाँ और पानी', Hazards: 'आपदा के खतरे', People: 'लोग', 'Transport and energy': 'परिवहन और ऊर्जा', 'Mining and power': 'खनन और बिजली',

  // layers
  'State and district outlines': 'राज्य और ज़िले की सीमाएँ', 'Land cover (ESA WorldCover 2021)': 'भूमि आवरण (ESA WorldCover 2021)',
  'Night lights (NASA Black Marble 2025)': 'रात की रोशनी (NASA Black Marble 2025)', 'Satellite imagery': 'उपग्रह चित्र', 'Elevation (colours)': 'ऊँचाई (रंगों में)',
  'Shaded relief and contours': 'उभरी भू-आकृति और समोच्च रेखाएँ', 'Protected areas': 'संरक्षित क्षेत्र', 'Major rivers (India-WRIS)': 'प्रमुख नदियाँ (India-WRIS)',
  'River basins and sub-basins': 'नदी बेसिन और उप-बेसिन', 'Named streams and lakes (OpenStreetMap)': 'नाम वाली धाराएँ और झीलें (OpenStreetMap)', 'Canals (India-WRIS)': 'नहरें (India-WRIS)',
  'Ground water by block (CGWB 2025)': 'ब्लॉकवार भूजल (CGWB 2025)', 'Surface water over time (JRC)': 'सतही जल समय के साथ (JRC)',
  'Water bodies by block (Census of Water Bodies)': 'ब्लॉकवार जलाशय (जल निकाय गणना)', 'Population density by district (Census 2011)': 'ज़िलावार जनसंख्या घनत्व (जनगणना 2011)',
  'Markets, banks, fuel and bus stands (PMGSY)': 'बाज़ार, बैंक, पेट्रोल पंप और बस अड्डे (PMGSY)', 'Block and panchayat headquarters (PMGSY)': 'ब्लॉक और पंचायत मुख्यालय (PMGSY)',
  'Registered water monitoring sites (India-WRIS)': 'दर्ज जल निगरानी स्थल (India-WRIS)', 'Major aquifers (CGWB)': 'प्रमुख जलभृत (CGWB)', 'Water flow (click the map)': 'पानी का बहाव (नक्शे पर क्लिक करें)',
  'Tested wells: fluoride and nitrate (CGWB 2024)': 'जाँचे गए कुएँ: फ्लोराइड और नाइट्रेट (CGWB 2024)', 'Large dams': 'बड़े बाँध', 'Towns and villages (Census 2011)': 'नगर और गाँव (जनगणना 2011)', 'Railways and stations': 'रेल लाइन और स्टेशन', 'Main roads': 'मुख्य सड़कें',
  'Power lines and substations': 'बिजली लाइनें और उपकेंद्र', 'Coal mines (Global Energy Monitor)': 'कोयला खदानें (Global Energy Monitor)', 'Mines and quarries (all minerals)': 'खदानें (सभी खनिज)',
  'Brick yards and clay pits (OpenStreetMap, partial)': 'ईंट भट्ठे और मिट्टी के गड्ढे (OpenStreetMap, अधूरा)', 'Iron ore mines (Global Energy Monitor)': 'लौह अयस्क खदानें (Global Energy Monitor)',
  'Steel plants (Global Energy Monitor)': 'इस्पात संयंत्र (Global Energy Monitor)', 'Cement plants (Global Energy Monitor)': 'सीमेंट संयंत्र (Global Energy Monitor)',
  'Solar and hydro plants (Global Energy Monitor)': 'सौर और पनबिजली संयंत्र (Global Energy Monitor)', 'Coal power plants (Global Energy Monitor)': 'कोयला बिजलीघर (Global Energy Monitor)',
  'Air monitors named in public records (Dhanbad–Jharia)': 'सरकारी रिकॉर्ड में दर्ज वायु मॉनिटर (धनबाद–झरिया)', 'Tree cover loss 2001–2025 (time-lapse)': 'वृक्ष आवरण की हानि 2001–2025 (साल-दर-साल)',
  'Surface water: before and after (JRC)': 'सतही जल: पहले और बाद (JRC)', 'Night lights: before and after (VIIRS)': 'रात की रोशनी: पहले और बाद (VIIRS)',
  'Built-up area: before and after (GHSL)': 'निर्मित क्षेत्र: पहले और बाद (GHSL)', 'Burn scars: before and after (MODIS)': 'आग के निशान: पहले और बाद (MODIS)',
  'Air: nitrogen dioxide from space (Sentinel-5P)': 'हवा: अंतरिक्ष से नाइट्रोजन डाइऑक्साइड (Sentinel-5P)', 'Rain: monsoon before and after (CHIRPS)': 'वर्षा: मानसून पहले और बाद (CHIRPS)',
  'Earthquake zones': 'भूकंप क्षेत्र', 'Flood extent 2000–2018 (Global Flood Database)': 'बाढ़ का फैलाव 2000–2018 (Global Flood Database)', 'Blocks (CD blocks)': 'प्रखंड (ब्लॉक)',
  'Assembly constituencies': 'विधानसभा क्षेत्र', 'Peaks and waterfalls': 'पहाड़ी चोटियाँ और झरने',

  // colour keys
  'State and district outline': 'राज्य और ज़िले की सीमा', 'Major river': 'प्रमुख नदी', 'City or town (Census 2011)': 'शहर या नगर (जनगणना 2011)', 'Village (Census 2011)': 'गाँव (जनगणना 2011)',
  'Block: safe': 'ब्लॉक: सुरक्षित', 'Block: semi-critical': 'ब्लॉक: अर्ध-गंभीर', 'Block: critical': 'ब्लॉक: गंभीर', 'Block: over-exploited': 'ब्लॉक: अति-दोहित', 'Block: not assessed': 'ब्लॉक: आकलन नहीं',

  // layer card
  'Source:': 'स्रोत:', 'Date:': 'तारीख़:', Opacity: 'गाढ़ापन', 'About this layer': 'इस परत के बारे में', 'Switch the layer on to see it.': 'देखने के लिए परत चालू करें।',
  'not stated by the source': 'स्रोत ने नहीं बताई', 'Varies by place': 'जगह के अनुसार अलग',

  // district page
  'People and land': 'लोग और भूमि', 'Air and power': 'हवा और बिजली', Water: 'पानी', 'Land and forest': 'भूमि और वन', 'District websites': 'ज़िले की वेबसाइटें', Air: 'हवा', Land: 'भूमि', Words: 'वेबसाइट',
  'District ·': 'ज़िला ·', 'km²': 'वर्ग किमी', CSV: 'CSV', 'people (2011)': 'लोग (2011)', forest: 'वन', 'built-up (estimate)': 'निर्मित क्षेत्र (अनुमान)', 'Largest towns, 2011': 'सबसे बड़े नगर, 2011',
  'People by district': 'ज़िलावार आबादी', 'monitors in the CPCB live feed': 'CPCB लाइव फ़ीड में मॉनिटर', 'manual air monitors': 'मैनुअल वायु मॉनिटर', 'coal power plants': 'कोयला बिजलीघर',
  'CPCB live feed monitors by district': 'ज़िलावार CPCB लाइव फ़ीड मॉनिटर', 'Manual monitors by district': 'ज़िलावार मैनुअल मॉनिटर', 'none here': 'यहाँ कोई नहीं',
  Rivers: 'नदियाँ', 'No major river is mapped through this district.': 'इस ज़िले से कोई प्रमुख नदी नक्शे में दर्ज नहीं है।', 'Ground water by block': 'ब्लॉकवार भूजल',
  'Press a class or a block to see it on the map.': 'किसी श्रेणी या ब्लॉक को नक्शे पर देखने के लिए दबाएँ।', 'Over Exploited': 'अति-दोहित', Critical: 'गंभीर', 'Semi-Critical': 'अर्ध-गंभीर', Safe: 'सुरक्षित', 'Not assessed': 'आकलन नहीं',
  'Not assessed:': 'आकलन नहीं:', 'Share of a year’s ground water that is drawn.': 'साल भर के भूजल में से कितना निकाला जाता है।', 'over 100%': '100% से अधिक', 'over 90% up to 100%': '90% से अधिक, 100% तक',
  'over 70% up to 90%': '70% से अधिक, 90% तक', 'up to 70%': '70% तक', 'Line: 100%. Quantity only, not quality.': 'रेखा: 100%। केवल मात्रा, गुणवत्ता नहीं।', 'Projects with canals': 'नहर वाली परियोजनाएँ',
  'India-WRIS. A mapped canal does not mean water is flowing in it.': 'India-WRIS। नक्शे पर नहर होने का मतलब यह नहीं कि उसमें पानी बह रहा है।',
  'Land cover · estimate': 'भूमि आवरण · अनुमान', Pie: 'वृत्त', Bar: 'पट्टी', 'Forest cover by district': 'ज़िलावार वन आवरण', 'Tree cover': 'वृक्ष आवरण', Cropland: 'खेती की भूमि', Grassland: 'घास भूमि',
  'Built-up': 'निर्मित', 'Permanent water': 'स्थायी जल', 'Bare / sparse vegetation': 'बंजर / विरल वनस्पति', Shrubland: 'झाड़ी भूमि', 'Herbaceous wetland': 'दलदली घास भूमि', 'by density': 'घनत्व के अनुसार',
  'Very dense': 'अति सघन', 'Moderately dense': 'मध्यम सघन', Open: 'खुला', 'What district websites say': 'ज़िले की वेबसाइटें क्या कहती हैं', 'What official sources say': 'सरकारी स्रोत क्या कहते हैं', 'not in 3D': '3D में नहीं', 'as 3D shape': '3D आकार में', 'district website': 'ज़िला वेबसाइट', 'Note:': 'नोट:',
  'Report (PDF)': 'रिपोर्ट (PDF)', 'Map picture': 'नक्शे की तस्वीर', 'All figures (CSV)': 'सभी आँकड़े (CSV)',

  // export and compare
  'What is on the map, as a PNG with its key and sources': 'नक्शे पर जो है, संकेत और स्रोत सहित PNG में', 'The map and the district’s figures, to print or save as PDF': 'नक्शा और ज़िले के आँकड़े, छापने या PDF में सहेजने के लिए',
  'A spreadsheet (CSV), each figure with its source': 'स्प्रेडशीट (CSV), हर आँकड़े के साथ उसका स्रोत', 'Compare districts': 'ज़िलों की तुलना', 'Forest cover': 'वन आवरण', 'Ground water drawn': 'निकाला गया भूजल',
  'Live air monitors': 'लाइव वायु मॉनिटर', 'Manual air monitors': 'मैनुअल वायु मॉनिटर', Population: 'आबादी', 'Forest area': 'वन क्षेत्र', 'Map:': 'नक्शा:', 'darker = more': 'गहरा = अधिक', 'Smallest first': 'सबसे कम पहले', 'Largest first': 'सबसे अधिक पहले',

  // 3D
  'Aerial picture': 'हवाई चित्र', 'Sharp satellite, 2025': 'साफ़ उपग्रह चित्र, 2025', 'Colours by height': 'ऊँचाई के रंग', Wind: 'पवन', Reset: 'रीसेट', More: 'और', '← Back to map': '← नक्शे पर लौटें',
  'Sides are a drawing, not real rock': 'किनारे केवल चित्र हैं, असली चट्टान नहीं', Top: 'ऊपर से', Off: 'बंद',

  // what is around a point, a circle or a drawn shape; the cards of things on the map
  'In this circle': 'इस गोले में', 'In the area you drew': 'आपके बनाए क्षेत्र में', 'What is mapped inside it': 'इसके भीतर नक्शे पर क्या है', 'Around this point': 'इस बिंदु के आसपास', 'Around this site': 'इस स्थान के आसपास',
  'Look within': 'दायरा', 'Nearest place': 'सबसे नज़दीकी जगह', 'Nearest river': 'सबसे नज़दीकी नदी', 'Protected nature': 'संरक्षित प्रकृति', 'Ground water': 'भूजल', 'Towns and villages': 'नगर और गाँव',
  Towns: 'नगर', Villages: 'गाँव', 'Towns, largest first': 'नगर, बड़े पहले', 'Villages, largest first': 'गाँव, बड़े पहले', 'Rivers and streams': 'नदियाँ और धाराएँ', 'Lakes and reservoirs': 'झीलें और जलाशय',
  'Mines, plants and yards': 'खदानें, संयंत्र और भट्ठे', 'Other mines, plants and yards': 'अन्य खदानें, संयंत्र और भट्ठे', 'Ground water, blocks it touches': 'भूजल: इससे लगे ब्लॉक',
  'Learn more': 'और जानें', Owner: 'मालिक', Capacity: 'क्षमता', District: 'ज़िला', Notified: 'अधिसूचित', 'Notified area': 'अधिसूचित क्षेत्र', Opened: 'शुरू हुआ', Surface: 'सतही',
  Overview: 'सार', Dams: 'बाँध', 'Districts it runs in or along': 'किन ज़िलों में या उनकी सीमा पर बहती है', 'Its canals on the map': 'नक्शे पर इसकी नहरें', 'What this map layer covers': 'इस परत में क्या शामिल है',
}
