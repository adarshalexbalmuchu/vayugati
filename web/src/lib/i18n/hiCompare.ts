/**
 * Hindi for the cards of "Change over time": the tree cover loss card (components/map/context/timeBar.ts, lossChart.ts) and the compare-two-years cards
 * (yearBar.ts, with the words of yearTopics.ts and the notes in the year manifests). English on the left exactly as shown, Hindi on the right.
 * Names of data sets and of the groups that make them stay as published; what a figure means and how to read it is in Hindi.
 * Added to the dictionary in hi.ts; tests in translate.test.ts check these against the English they translate.
 */
export const HI_COMPARE: Record<string, string> = {
  // the Sources page
  'Where it comes from': 'कहाँ से आया', 'On this map now': 'अभी इस नक्शे पर', Figures: 'आँकड़े', 'Rivers, dams and water': 'नदियाँ, बाँध और पानी',
  'Read more': 'और पढ़ें', 'Show less': 'कम दिखाएँ', Elevation: 'ऊँचाई', Forest: 'वन', 'Coal power plants': 'कोयला बिजलीघर', 'Air monitors': 'वायु मॉनिटर',
  Outlines: 'सीमाएँ', 'Rivers and basins': 'नदियाँ और बेसिन', Canals: 'नहरें', 'Protected areas': 'संरक्षित क्षेत्र', 'Ground water by block': 'ब्लॉकवार भूजल',
  Descriptions: 'विवरण', 'NA: no verified government figure found.': 'NA: कोई सत्यापित सरकारी आँकड़ा नहीं मिला।',
  // the card itself
  'Look at': 'देखें', 'Whole state': 'पूरा राज्य', 'Compare two years': 'दो वर्षों की तुलना', Left: 'बायाँ', Right: 'दायाँ',
  'What the colours mean': 'रंगों का मतलब', 'How to read this': 'इसे कैसे पढ़ें', 'About this map': 'इस नक्शे के बारे में', 'About these pictures': 'इन चित्रों के बारे में',
  'Tree cover loss': 'वृक्ष आवरण की हानि', 'Loss over time': 'समय के साथ हानि', 'Compare pictures': 'चित्रों की तुलना', 'Compare satellite pictures': 'उपग्रह चित्रों की तुलना',
  'Just this year': 'सिर्फ़ यह वर्ष', 'All loss so far': 'अब तक की सारी हानि', 'Hide mines': 'खदानें छिपाएँ', 'Show mines': 'खदानें दिखाएँ',
  Slow: 'धीमा', Normal: 'सामान्य', Fast: 'तेज़', 'Hectares lost each year': 'हर साल खोए हेक्टेयर', 'satellite estimate': 'उपग्रह अनुमान', 'two pictures': 'दो चित्र',
  'Landsat pictures, 30 m': 'Landsat चित्र, 30 मीटर', 'Sentinel-2 cloudless mosaics by EOX, 10 m': 'EOX के बादल-रहित Sentinel-2 मोज़ेक, 10 मीटर',
  'Landsat (30 m) and Sentinel-2 (10 m)': 'Landsat (30 मीटर) और Sentinel-2 (10 मीटर)',
  'Landsat (30 m), every five years': 'Landsat (30 मीटर), हर पाँच साल', 'Sentinel-2 (10 m), a sharper look from 2016': 'Sentinel-2 (10 मीटर), 2016 से और साफ़ चित्र',
  'Play the years one after another': 'वर्षों को एक के बाद एक चलाएँ', 'Pause the time-lapse': 'टाइम-लैप्स रोकें',

  // small controls that were still in English
  Guide: 'गाइड', 'No layer has that word. Try a shorter one.': 'इस शब्द की कोई परत नहीं है। छोटा शब्द आज़माएँ।', 'View as 3D slab': '3D स्लैब के रूप में देखें',
  Light: 'हल्का मोड', 'Answers from the assistant': 'सहायक के जवाब', 'Names always stay on top.': 'नाम हमेशा सबसे ऊपर रहते हैं।',
  'Drag a layer up or down. Top of the list = top of the map.': 'किसी परत को ऊपर या नीचे खींचें। सूची में सबसे ऊपर = नक्शे पर सबसे ऊपर।',

  // tree cover loss
  'Green is tree cover that stood in 2000. Pink is where it has been lost since: zoomed out, a stronger pink means a larger share of the trees there. Amber is loss from the last year or so. Most of the green is still standing.':
    'हरा रंग वह वृक्ष आवरण है जो 2000 में खड़ा था। गुलाबी वह जगह है जहाँ वह तब से खो गया है: दूर से देखने पर गहरा गुलाबी यानी वहाँ के पेड़ों का बड़ा हिस्सा खोया। पीला-नारंगी पिछले लगभग एक साल की हानि है। ज़्यादातर हरा अब भी खड़ा है।',
  'Green: tree cover that stood in 2000. Pink: lost since. Amber: lost in the last year or so.': 'हरा: 2000 में खड़ा वृक्ष आवरण। गुलाबी: तब से खोया। पीला-नारंगी: पिछले लगभग एक साल में खोया।',
  'Only the loss of the year shown is bright pink, with an amber glow. Loss from earlier years is faint, so you can see where it happened this year.':
    'केवल दिखाए गए वर्ष की हानि चटक गुलाबी है, पीले-नारंगी आभा के साथ। पहले के वर्षों की हानि फीकी है, ताकि दिखे कि इस साल कहाँ हुई।',
  'Drag the line: the earlier year is on the left, the later on the right. Zoom in on a mine or clearing (the buttons fly to some).':
    'रेखा को खींचें: पहले का वर्ष बाईं ओर है, बाद का दाईं ओर। किसी खदान या साफ़ किए गए इलाके पर ज़ूम करें (बटन कुछ जगहों पर ले जाते हैं)।',
  'Drag the line: the earlier year is on the left, the later on the right.': 'रेखा को खींचें: पहले का वर्ष बाईं ओर है, बाद का दाईं ओर।',
  'West Singhbhum': 'पश्चिमी सिंहभूम', 'East Singhbhum': 'पूर्वी सिंहभूम',
  'The Saranda iron ore belt (Gua, Kiriburu, Noamundi). Press “Show mines” to put the mines on the map beside the loss.': 'सारंडा की लौह अयस्क पट्टी (गुआ, किरीबुरु, नोआमुंडी)। हानि के बगल में खदानें नक्शे पर देखने के लिए “खदानें दिखाएँ” दबाएँ।',
  'The Rajmahal hills in the north-east. Press “Show mines” to put mines on the map beside the loss.': 'उत्तर-पूर्व की राजमहल पहाड़ियाँ। हानि के बगल में खदानें नक्शे पर देखने के लिए “खदानें दिखाएँ” दबाएँ।',
  'One of the districts with the most loss. Press “Show mines” to put mines on the map beside it.': 'सबसे ज़्यादा हानि वाले ज़िलों में से एक। उसके बगल में खदानें नक्शे पर देखने के लिए “खदानें दिखाएँ” दबाएँ।',
  'Bars start in 2015: earlier years were made with a different method and cannot be compared. Click a bar to see that year.':
    'पट्टियाँ 2015 से शुरू होती हैं: उससे पहले के वर्ष दूसरी विधि से बने थे और उनकी तुलना नहीं हो सकती। उस वर्ष को देखने के लिए किसी पट्टी पर क्लिक करें।',
  'The first year of the bars. Click a bar to see another year.': 'पट्टियों का पहला वर्ष। दूसरा वर्ष देखने के लिए किसी पट्टी पर क्लिक करें।',

  // the comparison of two satellite pictures
  'Left year': 'बायाँ वर्ष', 'Right year': 'दायाँ वर्ष',
  'Landsat 5, 7, 8 and 9 (USGS, public domain), dry-season pictures made on Google Earth Engine. Each blends one dry season (November to March) into one picture. Older years come from older satellites, so colours differ a little: look at shapes (pits, clearings, roads), not at tone. Every year is stretched to the screen the same way, a little brighter than Earth Engine\'s default, which changes how the pictures look and not what is in them.':
    'Landsat 5, 7, 8 और 9 (USGS, सार्वजनिक संपत्ति), Google Earth Engine पर बनाए गए सूखे मौसम के चित्र। हर चित्र एक सूखे मौसम (नवंबर से मार्च) को मिलाकर बनता है। पुराने वर्ष पुराने उपग्रहों से आते हैं, इसलिए रंग थोड़े अलग दिखते हैं: आकृतियाँ (गड्ढे, साफ़ किए इलाके, सड़कें) देखें, रंगत नहीं। हर वर्ष को स्क्रीन पर एक ही तरह खींचा गया है, Earth Engine की डिफ़ॉल्ट से थोड़ा चमकीला, जिससे चित्र का रूप बदलता है, उसमें क्या है यह नहीं।',
  'Landsat 5, 7, 8 and 9 (USGS, public domain), dry-season pictures made on Google Earth Engine; Sentinel-2 cloudless by EOX IT Services GmbH (contains modified Copernicus Sentinel data), CC BY-NC-SA 4.0. The two come from different satellites, so colours differ a little: look at shapes (pits, clearings, roads), not at tone.':
    'Landsat 5, 7, 8 और 9 (USGS, सार्वजनिक संपत्ति), Google Earth Engine पर बनाए गए सूखे मौसम के चित्र; Sentinel-2 cloudless by EOX IT Services GmbH (contains modified Copernicus Sentinel data), CC BY-NC-SA 4.0। दोनों अलग उपग्रहों से आते हैं, इसलिए रंग थोड़े अलग दिखते हैं: आकृतियाँ (गड्ढे, साफ़ किए इलाके, सड़कें) देखें, रंगत नहीं।',

  // surface water
  'Surface water: before and after': 'सतही जल: पहले और बाद', 'Permanent water in two years': 'दो वर्षों में स्थायी जल',
  'Drag the line: permanent water in the left year on the left, in the right year on the right. A reservoir or mine pit lake made in between shows only on the right.':
    'रेखा को खींचें: बाएँ वर्ष का स्थायी जल बाईं ओर, दाएँ वर्ष का दाईं ओर। बीच में बना जलाशय या खदान के गड्ढे की झील सिर्फ़ दाईं ओर दिखती है।',
  'Only permanent water is shown. Seasonal ponds and flooded fields are left out: JRC warns that in India they are easily overstated, and years with fewer satellite looks make them seem to appear. Dam names carry the year each was completed (National Register of Large Dams).':
    'केवल स्थायी जल दिखाया गया है। मौसमी तालाब और पानी भरे खेत छोड़ दिए गए हैं: JRC चेताता है कि भारत में वे आसानी से बढ़ा-चढ़ाकर दिख जाते हैं, और कम उपग्रह-झलक वाले वर्षों में वे अचानक उभरते लगते हैं। बाँधों के नाम के साथ उनके पूरे होने का वर्ष है (राष्ट्रीय बड़े बाँध रजिस्टर)।',
  'Source: JRC Global Surface Water v1.4 (Pekel et al. 2016), 30 m, shown at about 100 m.': 'स्रोत: JRC Global Surface Water v1.4 (Pekel et al. 2016), 30 मीटर, लगभग 100 मीटर पर दिखाया गया।',
  'Only permanent water is shown.': 'केवल स्थायी जल दिखाया गया है।',
  'permanent water': 'स्थायी जल', 'no satellite data that year (water there is not known)': 'उस वर्ष उपग्रह आँकड़े नहीं (वहाँ पानी का पता नहीं)',
  'Chandil dam (1992)': 'चांडिल बाँध (1992)', 'Panchkhero dam (2014)': 'पंचखेरो बाँध (2014)',
  'Chandil dam, completed in 1992 (National Register of Large Dams): its reservoir is not there in 1990 and shows from 2000 on.': 'चांडिल बाँध, 1992 में पूरा (राष्ट्रीय बड़े बाँध रजिस्टर): इसका जलाशय 1990 में नहीं है और 2000 से दिखता है।',
  'Panchkhero dam, completed in 2014 (National Register of Large Dams): its reservoir is not there in 2010 and shows from 2015 on.': 'पंचखेरो बाँध, 2014 में पूरा (राष्ट्रीय बड़े बाँध रजिस्टर): इसका जलाशय 2010 में नहीं है और 2015 से दिखता है।',
  'In 1990 the satellites did not see parts of the state well enough (grey): water there is not known, not absent.': '1990 में उपग्रह राज्य के कुछ हिस्सों को ठीक से नहीं देख पाए (धूसर): वहाँ पानी का पता नहीं है, यह नहीं कि पानी नहीं है।',
  '2021 is the last year JRC has published.': '2021 JRC का प्रकाशित आख़िरी वर्ष है।',
  'In 1990 the satellites did not see parts of the state well enough (grey): water there is not known, not absent. 2021 is the last year JRC has published.':
    '1990 में उपग्रह राज्य के कुछ हिस्सों को ठीक से नहीं देख पाए (धूसर): वहाँ पानी का पता नहीं है, यह नहीं कि पानी नहीं है। 2021 JRC का प्रकाशित आख़िरी वर्ष है।',

  // night lights
  'Night lights: before and after': 'रात की रोशनी: पहले और बाद', 'Lights at night in two years': 'दो वर्षों में रात की रोशनी',
  'Drag the line: the night sky seen from space in the left year on the left, in the right year on the right. Brighter and whiter is more light.':
    'रेखा को खींचें: अंतरिक्ष से दिखी रात की धरती, बाएँ वर्ष की बाईं ओर, दाएँ वर्ष की दाईं ओर। जितना चमकीला और सफ़ेद, उतनी ज़्यादा रोशनी।',
  'Lights seen at night are not industry or pollution: lit towns, plants and mines glow, and so do some gas flares and lit roads. A place getting brighter means more light seen, not necessarily more activity: new kinds of lamps look different to the sensor. 2022 onward is a later version of the product and is left out so the years are alike.':
    'रात में दिखती रोशनी उद्योग या प्रदूषण नहीं है: रोशन नगर, संयंत्र और खदानें चमकती हैं, और कुछ गैस फ़्लेयर और रोशन सड़कें भी। किसी जगह का चमकीला होना यानी ज़्यादा रोशनी दिखी, ज़रूरी नहीं कि ज़्यादा गतिविधि: नए तरह के लैंप सेंसर को अलग दिखते हैं। 2022 से आगे उत्पाद का बाद का संस्करण है और छोड़ा गया है ताकि वर्ष एक जैसे रहें।',
  'Source: VIIRS annual night-time lights v2.1 (Earth Observation Group, Colorado School of Mines; Elvidge et al. 2021), about 460 m, shown as published on a linear scale from 0 to 60 nW/(cm2 sr), the range of the Earth Engine catalog page.':
    'स्रोत: VIIRS annual night-time lights v2.1 (Earth Observation Group, Colorado School of Mines; Elvidge et al. 2021), लगभग 460 मीटर, जैसा प्रकाशित है वैसा, 0 से 60 nW/(cm2 sr) के रैखिक पैमाने पर, जो Earth Engine कैटलॉग पन्ने की सीमा है।',
  'Lights seen at night are not industry or pollution.': 'रात में दिखती रोशनी उद्योग या प्रदूषण नहीं है।',
  dark: 'अँधेरा', 'faint light': 'हल्की रोशनी', brighter: 'ज़्यादा चमकीला', bright: 'चमकीला', 'brightest (60 nW/(cm² sr) or more)': 'सबसे चमकीला (60 nW/(cm² sr) या ज़्यादा)',
  'Dhanbad and Bokaro': 'धनबाद और बोकारो', Jamshedpur: 'जमशेदपुर', 'Saranda forest': 'सारंडा जंगल',
  'Ranchi, the state capital: the lit area spreads out between the two years.': 'राँची, राज्य की राजधानी: दोनों वर्षों के बीच रोशन इलाका फैलता है।',
  'Jamshedpur and the steel works around it.': 'जमशेदपुर और उसके आसपास के इस्पात कारखाने।',
  'The Dhanbad and Bokaro coalfields and towns.': 'धनबाद और बोकारो के कोयला क्षेत्र और नगर।',
  'Brighten dim lights': 'धीमी रोशनी को चमकाएँ',
  'Makes faint lights easier to see, so small towns and roads show up. Nothing is added or removed. The colours now mean less light than before, so keep the same setting for both years.':
    'फीकी रोशनी को उभारता है, ताकि छोटे नगर और सड़कें दिखें। कुछ जोड़ा या हटाया नहीं गया है। अब रंग पहले से कम रोशनी दिखाते हैं, इसलिए दोनों वर्षों के लिए एक ही सेटिंग रखें।',
  '2013 is the first full year of this series.': '2013 इस शृंखला का पहला पूरा वर्ष है।',

  // built-up area
  'Built-up area: before and after': 'निर्मित क्षेत्र: पहले और बाद', 'Built-up area in two years': 'दो वर्षों में निर्मित क्षेत्र',
  'Drag the line: where buildings and other built surface were seen in the left year on the left, in the right year on the right. Darker means more of the 100 m square is built.':
    'रेखा को खींचें: जहाँ इमारतें और दूसरी बनी सतहें दिखीं, बाएँ वर्ष की बाईं ओर, दाएँ वर्ष की दाईं ओर। जितना गहरा रंग, 100 मीटर के वर्ग का उतना ज़्यादा हिस्सा बना हुआ।',
  'A satellite estimate: roads, large roofs and mines can be read as built-up, and small villages under trees can be missed, more in the early years. JRC fills in the years between its source pictures by interpolation, so a year is not a separate observation; the 2025 and 2030 layers of this dataset are extrapolations and are left out.':
    'यह उपग्रह अनुमान है: सड़कें, बड़ी छतें और खदानें निर्मित क्षेत्र पढ़ी जा सकती हैं, और पेड़ों के नीचे के छोटे गाँव छूट सकते हैं, शुरुआती वर्षों में ज़्यादा। JRC अपने मूल चित्रों के बीच के वर्षों को अंतर्वेशन से भरता है, इसलिए हर वर्ष अलग प्रेक्षण नहीं है; इस डेटा के 2025 और 2030 वाले स्तर अनुमान-विस्तार हैं और छोड़ दिए गए हैं।',
  'Source: Global Human Settlement Layer GHS-BUILT-S R2023A (European Commission JRC; Pesaresi et al. 2023), 100 m, shown as published (0 to 8,000 m2 of a 10,000 m2 square).':
    'स्रोत: Global Human Settlement Layer GHS-BUILT-S R2023A (European Commission JRC; Pesaresi et al. 2023), 100 मीटर, जैसा प्रकाशित है वैसा (10,000 वर्ग मीटर के वर्ग में 0 से 8,000 वर्ग मीटर)।',
  'A satellite estimate: roads, large roofs and mines can be read as built-up.': 'यह उपग्रह अनुमान है: सड़कें, बड़ी छतें और खदानें निर्मित क्षेत्र पढ़ी जा सकती हैं।',
  'a little built': 'थोड़ा बना हुआ', some: 'कुछ', more: 'ज़्यादा', 'mostly built': 'ज़्यादातर बना हुआ',
  'Ranchi, the state capital.': 'राँची, राज्य की राजधानी।', 'Jamshedpur, Adityapur and the steel works.': 'जमशेदपुर, आदित्यपुर और इस्पात कारखाने।',
  'Dhanbad and the Jharia coalfield towns.': 'धनबाद और झरिया कोयला क्षेत्र के नगर।',
  'The early satellite pictures are coarser, so small settlements are more often missed in 1990.': 'शुरुआती उपग्रह चित्र मोटे हैं, इसलिए 1990 में छोटी बस्तियाँ ज़्यादा बार छूट जाती हैं।',

  // burn scars
  'Burn scars: before and after': 'जले निशान: पहले और बाद', 'Burned area in two years': 'दो वर्षों में जला क्षेत्र',
  'Drag the line: the places the satellite saw burn in the left year on the left, in the right year on the right. The colour is the time of year: darker red earlier, brighter red later.':
    'रेखा को खींचें: जहाँ उपग्रह ने आग लगती देखी, बाएँ वर्ष की बाईं ओर, दाएँ वर्ष की दाईं ओर। रंग साल का समय बताता है: गहरा लाल पहले, चटक लाल बाद में।',
  'This is burned area, not active fires: small or short fires, and fires under cloud or smoke, are missed. It does not say what burned (forest floor, grass, farm stubble, a mine or a dump). Each year shows the last burn date of that calendar year.':
    'यह जला हुआ क्षेत्र है, चालू आग नहीं: छोटी या कम देर की आग, और बादल या धुएँ के नीचे की आग छूट जाती है। यह नहीं बताता कि क्या जला (जंगल की ज़मीन, घास, खेत का ठूँठ, खदान या कचरा)। हर वर्ष उस कैलेंडर वर्ष की आख़िरी जलने की तारीख़ दिखाता है।',
  'Source: MODIS MCD64A1 v6.1 monthly burned area (Giglio et al.; NASA LP DAAC), 500 m, drawn with the catalog’s own range (day 30 to 341).':
    'स्रोत: MODIS MCD64A1 v6.1 मासिक जला क्षेत्र (Giglio et al.; NASA LP DAAC), 500 मीटर, कैटलॉग की अपनी सीमा (दिन 30 से 341) से बनाया गया।',
  'Burned area, not active fires: small or short fires are missed.': 'जला क्षेत्र, चालू आग नहीं: छोटी या कम देर की आग छूट जाती है।',
  'burned early in the year': 'साल की शुरुआत में जला', 'early to middle': 'शुरुआत से बीच तक', 'middle to late': 'बीच से अंत तक', 'burned late in the year': 'साल के अंत में जला',
  'The Saranda forest and the iron ore belt in West Singhbhum.': 'सारंडा जंगल और पश्चिमी सिंहभूम की लौह अयस्क पट्टी।', 'Hazaribagh and the hills around it.': 'हज़ारीबाग और उसके आसपास की पहाड़ियाँ।',

  // nitrogen dioxide
  'Air: nitrogen dioxide before and after': 'हवा: नाइट्रोजन डाइऑक्साइड, पहले और बाद', 'Nitrogen dioxide in two years': 'दो वर्षों में नाइट्रोजन डाइऑक्साइड',
  'Drag the line: the yearly average of nitrogen dioxide in the air above each place, left year on the left, right year on the right. Warmer colours (yellow, red) mean more.':
    'रेखा को खींचें: हर जगह के ऊपर हवा में नाइट्रोजन डाइऑक्साइड का वार्षिक औसत, बायाँ वर्ष बाईं ओर, दायाँ वर्ष दाईं ओर। गर्म रंग (पीला, लाल) यानी ज़्यादा।',
  'A satellite measure of the whole column of air over each area about 5 km across, not the air at street level, and not PM2.5. Cloudy days have no value, so a yearly average is of the clear days. Hot spots mark where nitrogen dioxide is made (traffic, power plants, steel, coal) and are smeared downwind. Sulphur dioxide from the same satellite is not shown: it did not tell places apart here.':
    'लगभग 5 किमी चौड़े हर क्षेत्र के ऊपर हवा के पूरे स्तंभ का उपग्रह माप, सड़क के स्तर की हवा नहीं, और PM2.5 नहीं। बादल वाले दिनों का कोई मान नहीं होता, इसलिए वार्षिक औसत साफ़ दिनों का है। गर्म धब्बे वहाँ दिखते हैं जहाँ नाइट्रोजन डाइऑक्साइड बनती है (यातायात, बिजली संयंत्र, इस्पात, कोयला) और हवा की दिशा में फैल जाते हैं। इसी उपग्रह की सल्फ़र डाइऑक्साइड नहीं दिखाई गई: वह यहाँ जगहों में फ़र्क़ नहीं कर पाई।',
  'Source: Sentinel-5P TROPOMI (ESA / Copernicus), offline level 3, yearly mean, drawn with the Earth Engine catalog’s own range, 0 to 0.0002 mol/m².':
    'स्रोत: Sentinel-5P TROPOMI (ESA / Copernicus), ऑफ़लाइन लेवल 3, वार्षिक औसत, Earth Engine कैटलॉग की अपनी सीमा, 0 से 0.0002 mol/m², से बनाया गया।',
  'The whole column of air over about 5 km: not street-level air, and not PM2.5.': 'लगभग 5 किमी के ऊपर हवा का पूरा स्तंभ: सड़क के स्तर की हवा नहीं, और PM2.5 नहीं।',
  'almost none': 'लगभग नहीं', low: 'कम', higher: 'और ज़्यादा', high: 'ज़्यादा', highest: 'सबसे ज़्यादा',
  'The Dhanbad and Bokaro coalfields, steel works and power plants.': 'धनबाद और बोकारो के कोयला क्षेत्र, इस्पात कारखाने और बिजली संयंत्र।',
  '2019 is the first full year of the satellite; until August 2019 its pixels were larger (7 x 3.5 km, then 5.5 x 3.5 km).':
    '2019 उपग्रह का पहला पूरा वर्ष है; अगस्त 2019 तक इसके पिक्सेल बड़े थे (7 x 3.5 किमी, फिर 5.5 x 3.5 किमी)।',

  // rain
  'Rain: before and after': 'वर्षा: पहले और बाद', 'Monsoon rain in two years': 'दो वर्षों में मॉनसून की वर्षा',
  'Drag the line: the rain that fell from June to September of the left year on the left, of the right year on the right. Dark blue is the least rain, then green, yellow and red the most.':
    'रेखा को खींचें: जून से सितंबर में गिरी बारिश, बाएँ वर्ष की बाईं ओर, दाएँ वर्ष की दाईं ओर। गहरा नीला सबसे कम बारिश, फिर हरा, पीला और लाल सबसे ज़्यादा।',
  'Rain estimated from satellites and rain gauges over cells about 5.5 km wide, so hills and small valleys are smoothed. The monsoon is 1 June to 30 September, as the India Meteorological Department counts it. One wet or dry year says little about the climate. It is not a forecast and not a flood or drought declaration. Checked: over the state this data averages 1,085 mm a monsoon for 1981 to 2020 (our count), about 6% above IMD’s 1971 to 2020 normal of 1,022.9 mm (different periods).':
    'उपग्रहों और वर्षामापी से लगभग 5.5 किमी चौड़े खानों में अनुमानित वर्षा, इसलिए पहाड़ियाँ और छोटी घाटियाँ चिकनी हो जाती हैं। मॉनसून 1 जून से 30 सितंबर है, जैसा भारतीय मौसम विज्ञान विभाग गिनता है। एक गीला या सूखा वर्ष जलवायु के बारे में कम बताता है। यह पूर्वानुमान नहीं है और बाढ़ या सूखे की घोषणा नहीं। जाँच: राज्य भर में यह डेटा 1981 से 2020 के लिए औसतन 1,085 मिमी प्रति मॉनसून देता है (हमारी गिनती), जो IMD के 1971 से 2020 के सामान्य 1,022.9 मिमी से लगभग 6% ज़्यादा है (अलग अवधियाँ)।',
  'Source: CHIRPS (Funk et al. 2015; Climate Hazards Center, UC Santa Barbara), June to September totals, drawn with the Earth Engine catalog’s range for daily rain (1 to 17 mm a day) times the 122 days.':
    'स्रोत: CHIRPS (Funk et al. 2015; Climate Hazards Center, UC Santa Barbara), जून से सितंबर के योग, रोज़ की बारिश के Earth Engine कैटलॉग वाले दायरे (1 से 17 मिमी प्रतिदिन) को 122 दिनों से गुणा करके बनाया गया।',
  'Estimated over cells about 5.5 km wide. One year says little about the climate.': 'लगभग 5.5 किमी चौड़े खानों पर अनुमानित। एक वर्ष जलवायु के बारे में कम बताता है।',
  'least rain': 'सबसे कम बारिश', much: 'बहुत', most: 'सबसे ज़्यादा',

  // flood plain
  'Floods mapped 2000 to 2018: the darker, the more events.': '2000 से 2018 तक नक्शे में दर्ज बाढ़ें: जितना गहरा, उतनी ज़्यादा घटनाएँ।',
}

/** The tree cover loss card's changing sentences. Placed before the other patterns in translate.ts. */
const place = (p: string): string => (p === 'Jharkhand' ? 'झारखंड' : p)
export const PATTERNS_COMPARE: [RegExp, (m: RegExpMatchArray, district: (n: string) => string | null, tr: (t: string) => string) => string | null][] = [
  [/^(Jharkhand|.+ district) · (\d{4})–(\d{4})$/, (m, d) => {
    const where = m[1] === 'Jharkhand' ? place(m[1]) : d(m[1].replace(/ district$/, '')) ? `${d(m[1].replace(/ district$/, ''))} ज़िला` : null
    return where ? `${where} · ${m[2]}–${m[3]}` : null
  }],
  [/^(Jharkhand|.+ district) · Hansen et al\. \/ Global Forest Watch, 30 m$/, (m, d) => {
    const where = m[1] === 'Jharkhand' ? place(m[1]) : d(m[1].replace(/ district$/, '')) ? `${d(m[1].replace(/ district$/, ''))} ज़िला` : null
    return where ? `${where} · Hansen et al. / Global Forest Watch, 30 मीटर` : null
  }],
  [/^Tree cover lost between (\d{4}) and (\d{4})$/, (m) => `वृक्ष आवरण ${m[1]} से ${m[2]} के बीच खोया`],
  [/^Tree cover lost in (\d{4})$/, (m) => `${m[1]} में खोया वृक्ष आवरण`],
  [/^(\d{4}): tree cover lost in this year \(earlier years faint\)$/, (m) => `${m[1]}: इसी वर्ष खोया वृक्ष आवरण (पिछले वर्ष फीके)`],
  [/^hectares lost in (\d{4})$/, (m) => `${m[1]} में खोए हेक्टेयर`],
  [/^(\d{4}): ([\d,]+) ha$/, (m) => `${m[1]}: ${m[2]} हेक्टेयर`],
  [/^Up ([\d,]+) ha from (\d{4})\. Click a bar to see another year\.$/, (m) => `${m[2]} से ${m[1]} हेक्टेयर अधिक। दूसरा वर्ष देखने के लिए किसी पट्टी पर क्लिक करें।`],
  [/^Down ([\d,]+) ha from (\d{4})\. Click a bar to see another year\.$/, (m) => `${m[2]} से ${m[1]} हेक्टेयर कम। दूसरा वर्ष देखने के लिए किसी पट्टी पर क्लिक करें।`],
  [/^The same as in (\d{4})\. Click a bar to see another year\.$/, (m) => `${m[1]} के बराबर। दूसरा वर्ष देखने के लिए किसी पट्टी पर क्लिक करें।`],
  [/^No tree cover loss detected here, (\d{4})–(\d{4})$/, (m) => `यहाँ ${m[1]}–${m[2]} में वृक्ष आवरण की कोई हानि नहीं मिली`],
  [/^Comparing (\d{4}) and (\d{4})$/, (m) => `${m[1]} और ${m[2]} की तुलना`],
  [/^(\d{4}) and (\d{4})$/, (m) => `${m[1]} और ${m[2]}`],
  [/^Left: (\d{4}) \u00B7 Right: (\d{4})$/, (m) => `बायाँ: ${m[1]} \u00B7 दायाँ: ${m[2]}`],
  [/^Show (\d{4}) on the right$/, (m) => `${m[1]} को दाईं ओर दिखाएँ`],
  [/^Source: (.+)$/, (m) => `स्रोत: ${m[1]}`],
  [/^Heights ×([\d.]+)$/, (m) => `ऊँचाई ×${m[1]}`],
  [/^Loss each year since (\d{4})$/, (m) => `${m[1]} से हर साल की हानि`],
  [/^Temporarily hidden during comparison: (.+)\. They come back when you close it\.$/, (m, _d, tr) =>
    `तुलना के दौरान कुछ देर के लिए छिपाई गई: ${m[1].split(', ').map(tr).join(', ')}। इसे बंद करने पर वापस आ जाएँगी।`],
  [/^Tree cover means trees taller than 5 m with at least (\d+)% canopy in 2000 .+Where loss happened can be read from the map\. .+$/s, (m) =>
    `वृक्ष आवरण का मतलब 5 मीटर से ऊँचे पेड़ हैं जिनका 2000 में कम से कम ${m[1]}% छत्र था (FAO और भारतीय वन सर्वेक्षण की परिभाषा); आँकड़े: Hansen et al. (मैरीलैंड विश्वविद्यालय, Google, USGS, NASA), Global Forest Watch के ज़रिये, 30 मीटर।\n\n` +
    'हानि का मतलब है उस वर्ष पेड़ हटा दिए गए या नष्ट हुए: कटाई, खनन, आग, कटान या तूफ़ान। यह वनों की कटाई के बराबर नहीं है, बागान और पेड़ों की फ़सलें इसमें शामिल हैं, और दोबारा उगना घटाया नहीं गया है।\n\n' +
    'हानि कहाँ हुई, यह नक्शे से पढ़ा जा सकता है। एक वर्ष में कितनी हानि हुई, इसकी तुलना दूसरे वर्ष से सिर्फ़ 2015 से हो सकती है: उपग्रह और विधि बदली (2011 से नई पहचान, 2013 से Landsat 8), और Global Forest Watch कहता है कि 2015 से पहले के आँकड़े बाद के वर्षों से मेल नहीं खाते। इसलिए सालाना पट्टियाँ 2015 से शुरू होती हैं, और उससे पहले नक्शा दिखाता है कि हानि कहाँ हुई, कितनी नहीं। पट्टियाँ हर वर्ष खोए वृक्ष आवरण के हेक्टेयर हैं, जो राज्य या ज़िले की रूपरेखा के भीतर डेटा के 30 मीटर पिक्सेल गिनकर निकाले गए (ज़िलों की रूपरेखा अनुमानित हैं)।'],
]
