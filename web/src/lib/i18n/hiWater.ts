/**
 * Hindi for "Where this area's water comes from": the card in the side panel (components/map/context/regionWaterCard.ts), its button, and the
 * district report's water page (lib/regionWaterReport.ts, spoken with `say`). English on the left exactly as shown, Hindi on the right.
 * River, dam, block and place names stay as published. Written 14 Dec 2026; a Hindi reader should check them.
 */
export const HI_WATER: Record<string, string> = {
  // the chart-led card
  'Land that sends water in': 'ज़मीन जो पानी भेजती है',
  'Where water comes in and goes out': 'पानी कहाँ से आता है और कहाँ जाता है',
  'Band width is the land drained at the largest crossing of that stream, in km². Blue comes in, amber goes out.': 'पट्टी की चौड़ाई उस धारा के सबसे बड़े पार-बिंदु पर बहकर आने वाली ज़मीन है, वर्ग किमी में। नीला रंग आने वाला पानी है, नारंगी जाने वाला।',
  'On the map and in the 3D model, a blue ring is where a river comes in and an amber ring is where a large river leaves.': 'नक्शे और 3D मॉडल में नीला घेरा वह जगह है जहाँ नदी अंदर आती है, और नारंगी घेरा वह जहाँ बड़ी नदी बाहर निकलती है।',
  'storage not published': 'भंडारण प्रकाशित नहीं',
  'Bar: water stored when full.': 'पट्टी: भरे होने पर जमा पानी।',
  'Monitoring stations': 'निगरानी केंद्र', 'In the area': 'इलाके में', 'On the land above': 'ऊपर की ज़मीन पर',
  'Fluoride over the limit (1.5 mg/l)': 'फ्लोराइड सीमा से ऊपर (1.5 मिग्रा/ली)', 'Nitrate over the limit (45 mg/l)': 'नाइट्रेट सीमा से ऊपर (45 मिग्रा/ली)',
  'Dashed line: the 3 mg/l BOD criterion.': 'बिंदीदार रेखा: BOD का 3 मिग्रा/ली का मानक।',
  'How this is worked out, and the sources': 'यह कैसे निकाला गया, और स्रोत',
  'A river that runs along the border crosses it many times; the drawing shows the largest crossing.': 'जो नदी सीमा के साथ-साथ बहती है वह उसे कई बार पार करती है; चित्र में सबसे बड़ा पार-बिंदु दिखाया गया है।',
  // the button and the card
  // measured and reported on the land (15 Dec 2026)
  'Measured and reported on this land': 'इस ज़मीन पर मापा और दर्ज किया गया',
  'Counts of published records: monitoring stations, wells tested, the drinking water villages list, and river stretches listed as polluted.': 'प्रकाशित रिकॉर्ड की गिनती: निगरानी केंद्र, जाँचे गए कुएँ, गाँवों के बताए पीने के पानी के स्रोत, और प्रदूषित बताई गई नदी की पट्टियाँ।',
  'Monitoring stations in the area': 'इलाके में निगरानी केंद्र', 'Monitoring stations on the land above': 'ऊपर की ज़मीन पर निगरानी केंद्र', 'Monitoring stations in the district': 'ज़िले में निगरानी केंद्र',
  'none listed': 'कोई सूचीबद्ध नहीं',
  'ground water level wells': 'भूजल स्तर वाले कुएँ', 'rainfall gauges': 'वर्षामापी', 'water quality stations': 'जल गुणवत्ता केंद्र', 'reservoir stations': 'जलाशय केंद्र',
  'Wells tested in the area (2024)': 'इलाके में जाँचे गए कुएँ (2024)', 'Wells tested on the land above (2024)': 'ऊपर की ज़मीन पर जाँचे गए कुएँ (2024)', 'Wells tested in the district (2024)': 'ज़िले में जाँचे गए कुएँ (2024)',
  '{n} tested: {f} over the fluoride limit, {no3} over the nitrate limit': '{n} जाँचे गए: {f} फ्लोराइड की सीमा से ऊपर, {no3} नाइट्रेट की सीमा से ऊपर',
  'Drinking water sources villages list in the area': 'इलाके के गाँव जिन पीने के पानी के स्रोतों को बताते हैं', 'Drinking water sources villages list on the land above': 'ऊपर की ज़मीन के गाँव जिन पीने के पानी के स्रोतों को बताते हैं', 'Drinking water sources villages list in the district': 'ज़िले के गाँव जिन पीने के पानी के स्रोतों को बताते हैं',
  'of {n} villages with a record': 'रिकॉर्ड वाले {n} गाँवों में से',
  'The monitoring stations, wells and villages are counted only inside Jharkhand, so for the land above they cover only its part inside the state.': 'निगरानी केंद्र, कुएँ और गाँव केवल झारखंड के भीतर गिने जाते हैं, इसलिए ऊपर की ज़मीन के लिए ये केवल उसका राज्य के भीतर का हिस्सा दिखाते हैं।', 'Rivers of the area with a polluted stretch listed by CPCB': 'इलाके की नदियाँ जिनकी एक पट्टी CPCB ने प्रदूषित बताई है', 'Rivers of the land above with a polluted stretch listed by CPCB': 'ऊपर की ज़मीन की नदियाँ जिनकी एक पट्टी CPCB ने प्रदूषित बताई है', 'Rivers of the district with a polluted stretch listed by CPCB': 'ज़िले की नदियाँ जिनकी एक पट्टी CPCB ने प्रदूषित बताई है',
  'highest BOD {v} mg/l; priority {p}': 'सबसे अधिक BOD {v} मिग्रा/ली; प्राथमिकता {p}',
  'from Harmu Bridge to where it meets the Subarnarekha': 'Harmu Bridge से वहाँ तक जहाँ यह Subarnarekha से मिलती है',
  'from Hatia Road Bridge, Ranchi, to Ghatisla Bridge': 'Hatia Road Bridge, Ranchi से Ghatisla Bridge तक',
  'from Rohini Project, Ranchi, to Sindri': 'Rohini Project, Ranchi से Sindri तक',
  'at Galudih Barrage': 'Galudih Barrage पर',
  'before it meets the Subarnarekha': 'Subarnarekha से मिलने से पहले',
  'from Kanke Dam to BIT Mesra, Ranchi': 'Kanke Dam से BIT Mesra, Ranchi तक',
  'near Telmucho Bridge': 'Telmucho Bridge के पास',
  'tributary at Patratu': 'Patratu पर सहायक नदी',
  'at Manoharpur, after it meets the Koina': 'Manoharpur पर, Koina से मिलने के बाद',
  'at Manoharpur': 'Manoharpur पर',
  'These layers cover Jharkhand only, so for the land above they count only its part inside the state. Stations: India-WRIS listing (the number of stations, not how well they report). Wells: Central Ground Water Board, Ground Water Quality Year Book of Jharkhand 2024; a sample of wells against the BIS IS 10500 limits, fluoride 1.5 and nitrate 45 mg/l, counted if any of its tests was over. Villages: Census of India 2011 village directory, counted from the sources each village lists (a village can list several). Polluted stretches: Central Pollution Control Board, September 2025, from the monitoring of 2022 and 2023; BOD over 3 mg/l, priority III worst to V; a river that is not listed was within the limit at the points monitored or was not monitored, and rivers the map does not hold are not checked.':
    'ये परतें केवल झारखंड को ढकती हैं, इसलिए ऊपर की ज़मीन के लिए ये केवल उसका राज्य के भीतर का हिस्सा गिनती हैं। केंद्र: India-WRIS की सूची (केंद्रों की संख्या, यह नहीं कि वे कितनी अच्छी तरह रिपोर्ट करते हैं)। कुएँ: केंद्रीय भूजल बोर्ड, झारखंड भूजल गुणवत्ता वार्षिकी 2024; कुओं का एक नमूना BIS IS 10500 की सीमाओं के सामने, फ्लोराइड 1.5 और नाइट्रेट 45 मिग्रा/ली, किसी भी जाँच में सीमा से ऊपर होने पर गिना गया। गाँव: भारत की जनगणना 2011 की गाँव निर्देशिका, हर गाँव के बताए स्रोतों से गिना गया (एक गाँव कई बता सकता है)। प्रदूषित पट्टियाँ: केंद्रीय प्रदूषण नियंत्रण बोर्ड, सितंबर 2025, 2022 और 2023 की निगरानी से; BOD 3 मिग्रा/ली से ऊपर, प्राथमिकता III सबसे खराब से V तक; जो नदी सूची में नहीं है वह निगरानी के बिंदुओं पर सीमा के भीतर थी या उसकी निगरानी नहीं हुई, और जो नदियाँ नक्शे में नहीं हैं उनकी जाँच नहीं हुई।',
  'Where does this area’s water come from?': 'इस इलाके का पानी कहाँ से आता है?',
  'Where this area’s water comes from': 'इस इलाके का पानी कहाँ से आता है',
  'The drawn area': 'खींचा गया इलाका',
  'Where its water comes from': 'इसका पानी कहाँ से आता है',
  'The streams that bring water in and take it out, the land that sends it, and the dams, canals and places on the way: a terrain-based estimate, drawn on the map.': 'पानी लाने और ले जाने वाली धाराएँ, उसे भेजने वाली ज़मीन, और रास्ते के बाँध, नहरें और जगहें: ज़मीन की बनावट पर आधारित अनुमान, नक्शे पर खींचा हुआ।',
  'Reading the dams, canals and places…': 'बाँध, नहरें और जगहें पढ़ी जा रही हैं…',
  'The dams, canals and places could not be read.': 'बाँध, नहरें और जगहें पढ़ी नहीं जा सकीं।',
  'That area is outside the mapped flow grid.': 'यह इलाका नक्शे के प्रवाह-ग्रिड से बाहर है।',
  'Land in the area': 'इलाके की ज़मीन', 'Land outside it that sends water in': 'बाहर की ज़मीन जो इसमें पानी भेजती है', 'none counted': 'कोई गिनी नहीं गई',
  'Where water comes in': 'पानी कहाँ से आता है', 'Where water goes out': 'पानी कहाँ से निकलता है',
  'Large dams in the area': 'इलाके के बड़े बाँध', 'Large dams on the land above it': 'ऊपर की ज़मीन के बड़े बाँध',
  'No large dam from the National Register of Large Dams stands in the area or on the land above it.': 'राष्ट्रीय बड़े बाँध रजिस्टर का कोई बड़ा बाँध इस इलाके में या इसके ऊपर की ज़मीन पर नहीं है।',
  'Storage, height, year and owner as published in the National Register of Large Dams (CWC). The land draining to a dam is the grid’s estimate, shown only where the dam sits on its own mapped river. The model does not know how a dam is run: what it releases, or holds back, is not shown.':
    'भंडारण, ऊँचाई, वर्ष और मालिक वही हैं जो राष्ट्रीय बड़े बाँध रजिस्टर (CWC) में छपे हैं। बाँध तक पानी भेजने वाली ज़मीन ग्रिड का अनुमान है, और तभी दिखाई जाती है जब बाँध अपनी दर्ज नदी पर बैठा हो। मॉडल नहीं जानता कि बाँध कैसे चलाया जाता है: वह कितना छोड़ता या रोकता है, यह नहीं दिखता।',
  'Canals mapped in the area or above it': 'इलाके या उसके ऊपर दर्ज नहरें', 'Project not named': 'परियोजना का नाम नहीं',
  'No canal on the India-WRIS map runs in the area or on the land above it.': 'India-WRIS नक्शे की कोई नहर इस इलाके में या ऊपर की ज़मीन पर नहीं चलती।',
  'India-WRIS canal map, counted by named canal. The model does not route water through canals: it shows where canals are, not where they take water from or put it back.':
    'India-WRIS का नहर नक्शा, नामित नहर के हिसाब से गिना गया। मॉडल पानी को नहरों से नहीं गुज़ारता: यह दिखाता है कि नहरें कहाँ हैं, यह नहीं कि वे पानी कहाँ से लेती या कहाँ लौटाती हैं।',
  'Basins, ground water and land': 'बेसिन, भूजल और ज़मीन',
  'Which river basins and ground water blocks the area and the land above it touch, and what covers the land.': 'इलाका और उसके ऊपर की ज़मीन किन नदी बेसिनों और भूजल ब्लॉकों को छूती है, और ज़मीन पर क्या है।',
  'River basins of the area': 'इलाके के नदी बेसिन', 'River basins of the land above': 'ऊपर की ज़मीन के नदी बेसिन',
  'Ground water blocks the area touches': 'इलाके को छूने वाले भूजल ब्लॉक', 'Blocks on the land above': 'ऊपर की ज़मीन के ब्लॉक',
  'Land cover of the area (estimate)': 'इलाके की भू-आच्छादन (अनुमान)', 'Land cover of the land above (estimate)': 'ऊपर की ज़मीन की भू-आच्छादन (अनुमान)',
  'Basins: India-WRIS. Blocks and their ratings: Central Ground Water Board, 2025; a block is counted if any part of it lies in the area or on the land above (sampled about every 700 m). Land cover: ESA WorldCover 2021, our count from the map’s land cover picture, an estimate. Ground water is not part of the surface-flow estimate.':
    'बेसिन: India-WRIS। ब्लॉक और उनकी श्रेणियाँ: केंद्रीय भूजल बोर्ड, 2025; ब्लॉक तब गिना गया जब उसका कोई भी हिस्सा इलाके में या ऊपर की ज़मीन पर हो (लगभग हर 700 मीटर पर जाँचा)। भू-आच्छादन: ESA WorldCover 2021, नक्शे के भू-आच्छादन चित्र से हमारी गिनती, एक अनुमान। भूजल सतही-प्रवाह के अनुमान का हिस्सा नहीं है।',
  'Upstream: what drains into this area': 'ऊपर की ओर: इस इलाके में क्या आकर मिलता है',
  'Nothing mapped lies on the land that drains to this area.': 'इस इलाके तक पानी भेजने वाली ज़मीन पर नक्शे में कुछ दर्ज नहीं है।',
  'Counted by each place’s centre point inside the blue area. Villages and towns are from Census 2011; mines, plants and yards are what is mapped, a partial list. Being upstream does not mean a place sends anything to this area.':
    'हर जगह उसके केंद्र बिंदु से गिनी गई है, जो नीले क्षेत्र के भीतर हो। गाँव और नगर जनगणना 2011 से हैं; खदानें, संयंत्र और भट्ठे वही हैं जो नक्शे पर दर्ज हैं, यानी अधूरी सूची। ऊपर की ओर होने का मतलब यह नहीं कि कोई जगह इस इलाके तक कुछ भेजती है।',
  'Where the water goes from here': 'यहाँ से पानी कहाँ जाता है', 'Everything mapped along it': 'इसके साथ दर्ज सब कुछ',
  'A stream (not one of the major rivers)': 'एक धारा (प्रमुख नदियों में से नहीं)',
  // the report for a town or a village (lib/placeReport.ts)
  'A block-level assessment, not a measurement at this place; local conditions can differ.': 'यह ब्लॉक-स्तर का आकलन है, इस जगह का माप नहीं; स्थानीय हालात अलग हो सकते हैं।',
  'A count for the whole block, not for this place.': 'यह पूरे ब्लॉक की गिनती है, इस जगह की नहीं।',
  'Air monitors near this place': 'इस जगह के पास वायु मॉनिटर',
  'All counted in {block}': 'सब {block} में गिने गए',
  'Area (Census 2011)': 'क्षेत्रफल (जनगणना 2011)',
  'Around this place, within {km} km': 'इस जगह के आसपास, {km} किमी के भीतर',
  'Census 2011 is the latest census: today’s population is higher.': 'जनगणना 2011 सबसे ताज़ा जनगणना है: आज की जनसंख्या इससे अधिक है।',
  'Census of India 2011, Village Directory, via India-WRIS.': 'भारत की जनगणना 2011, ग्राम निर्देशिका, India-WRIS के माध्यम से।',
  'Central Ground Water Board, Dynamic Ground Water Resources assessment 2025, via India-WRIS.': 'केंद्रीय भूजल बोर्ड, गतिशील भूजल संसाधन आकलन 2025, India-WRIS के माध्यम से।',
  'Class': 'श्रेणी',
  'Counts as published for this place; no shares are worked out.': 'इस जगह के लिए जैसे प्रकाशित हैं वैसी गिनतियाँ; कोई हिस्सेदारी नहीं निकाली गई।',
  'Distance': 'दूरी',
  'Distances are straight-line and approximate, from the place’s point on the map.': 'दूरियाँ सीधी रेखा में और लगभग हैं, नक्शे पर जगह के बिंदु से।',
  'Drawn each year': 'हर साल निकाला गया',
  'Drinking water sources in the village (Census 2011)': 'गाँव में पीने के पानी के स्रोत (जनगणना 2011)',
  'Drinking water: wells tested within {km} km, 2024': 'पीने का पानी: {km} किमी के भीतर जाँचे गए कुएँ, 2024',
  'Females per 1,000 males': 'प्रति 1,000 पुरुषों पर महिलाएँ',
  'Forest cover of the district': 'ज़िले का वन आच्छादन',
  'Gram panchayat': 'ग्राम पंचायत',
  'Ground water in the block (CGWB 2025)': 'ब्लॉक का भूजल (CGWB 2025)',
  'Households (2011)': 'परिवार (2011)',
  'Irrigated land, recorded separately: {ha} ha.': 'सिंचित भूमि, अलग दर्ज: {ha} हेक्टेयर।',
  'Land cover within {km} km (estimate)': '{km} किमी के भीतर भू-आच्छादन (अनुमान)',
  'Land use, hectares (Census 2011)': 'भूमि उपयोग, हेक्टेयर (जनगणना 2011)',
  'Listed': 'दर्ज',
  'Manual (sampled, reported later)': 'मैनुअल (नमूना लेकर, बाद में रिपोर्ट)',
  'Men / women': 'पुरुष / महिलाएँ',
  'Milligrams per litre. Permissible limits for drinking water (BIS IS 10500): fluoride 1.5, nitrate 45. The wells tested are a sample, not every well; a well near this place says nothing certain about its own water.': 'मिलीग्राम प्रति लीटर। पीने के पानी की स्वीकार्य सीमाएँ (BIS IS 10500): फ्लोराइड 1.5, नाइट्रेट 45। जाँचे गए कुएँ एक नमूना हैं, हर कुआँ नहीं; इस जगह के पास का कोई कुआँ अपने पानी के बारे में भी पक्का कुछ नहीं बताता।',
  'Nearest town': 'सबसे नज़दीकी नगर',
  'No tested well in the list within this distance': 'इस दूरी के भीतर सूची में कोई जाँचा गया कुआँ नहीं',
  'None mapped': 'नक्शे में कोई नहीं',
  'None with a published position': 'किसी की प्रकाशित स्थिति नहीं',
  'Not recorded': 'दर्ज नहीं',
  'Of them in use': 'इनमें से उपयोग में',
  'Only what is mapped is listed; mines, plants and yards are a partial list. This is a look at what is mapped around the place, not a health or pollution assessment.': 'केवल वही सूचीबद्ध है जो नक्शे पर दर्ज है; खदानों, संयंत्रों और भट्ठों की सूची अधूरी है। यह जगह के आसपास जो दर्ज है उसकी झलक है, स्वास्थ्य या प्रदूषण का आकलन नहीं।',
  'People (2011)': 'लोग (2011)',
  'People in the district (2011)': 'ज़िले के लोग (2011)',
  'Recorded': 'दर्ज',
  'River or stream': 'नदी या धारा',
  'Scheduled Tribes and Castes, 2011': 'अनुसूचित जनजातियाँ और जातियाँ, 2011',
  'Straight-line distances. A monitor is a point of measurement, not a reading for this place. Most places in Jharkhand have no monitor nearby.': 'सीधी रेखा की दूरियाँ। मॉनिटर माप का एक बिंदु है, इस जगह की रीडिंग नहीं। झारखंड की ज़्यादातर जगहों के पास कोई मॉनिटर नहीं है।',
  'The district it is in: {name}': 'यह जिस ज़िले में है: {name}',
  'Use': 'उपयोग',
  'Water bodies in the block (Census of Water Bodies, 2018-19)': 'ब्लॉक के जल निकाय (जल निकायों की गणना, 2018-19)',
  'Yes': 'हाँ',
  'on the {river}': '{river} पर',
  '{name}, at a glance': '{name}, एक नज़र में',
  '{n} people in 2011': '2011 में {n} लोग',
  '{pct}% of the extractable amount': 'निकालने योग्य मात्रा का {pct}%',
  'Net area sown': 'शुद्ध बोया गया क्षेत्र',
  'Fallow (current)': 'परती (चालू)',
  'Fallow (other)': 'परती (अन्य)',
  'Culturable waste': 'खेती योग्य बंजर',
  'Non-agricultural use': 'गैर-कृषि उपयोग',
  'Barren, uncultivable': 'बंजर, खेती के अयोग्य',
  'Tap water (treated)': 'नल का पानी (शोधित)',
  'Tap water (untreated)': 'नल का पानी (अशोधित)',
  'Covered well': 'ढका कुआँ',
  'Uncovered well': 'खुला कुआँ',
  'Tube well or borehole': 'नलकूप या बोरवेल',
  'Spring': 'झरना',
  'River or canal': 'नदी या नहर',
  'Tank, pond or lake': 'टंकी, तालाब या झील',
  'Ponds': 'तालाब',
  'Check-dams and percolation tanks': 'चेक-डैम और रिसाव टैंक',
  'Tanks': 'टंकियाँ',
  'Reservoirs': 'जलाशय',
    'Kind': 'प्रकार',
    'City': 'शहर',
    'Detail': 'ब्योरा',
    'Group': 'समूह',
    'Hectares': 'हेक्टेयर',
    'No': 'नहीं',
    'Unnamed': 'बिना नाम',
    'Lake': 'झील',
    'Large dam': 'बड़ा बाँध',
    'What': 'क्या',
    'Name': 'नाम',
    'Monitor': 'मॉनिटर',
    'Live (continuous)': 'लाइव (लगातार)',
  // the report's water page
  'Where the district’s water comes from': 'ज़िले का पानी कहाँ से आता है', Item: 'मद', 'What the map shows': 'नक्शा क्या दिखाता है',
  'Land in the district': 'ज़िले की ज़मीन', 'at least': 'कम से कम', none: 'कोई नहीं',
  'Rivers and streams that bring water in': 'पानी लाने वाली नदियाँ और धाराएँ', 'Rivers and streams that take water out': 'पानी ले जाने वाली नदियाँ और धाराएँ',
  'River basins of the district': 'ज़िले के नदी बेसिन', 'Large dams in the district': 'ज़िले के बड़े बाँध',
  'Canals mapped in or above the district': 'ज़िले या उसके ऊपर दर्ज नहरें', 'Ground water blocks the district touches': 'ज़िले को छूने वाले भूजल ब्लॉक',
  'a smaller stream': 'एक छोटी धारा', 'and {n} more': 'और {n} अन्य', '{n} smaller streams': '{n} छोटी धाराएँ', 'on {river}': '{river} पर',
  '{n} million m³ when full': 'भरे होने पर {n} मिलियन घन मीटर', 'land draining to it about {n} km² (modelled)': 'इस तक पानी भेजने वाली ज़मीन लगभग {n} वर्ग किमी (मॉडल से)',
  '{n} canals in {p} projects: {names}': '{p} परियोजनाओं में {n} नहरें: {names}', 'Followed downstream: {river}': 'नीचे की ओर: {river}',
  'then it leaves Jharkhand': 'फिर झारखंड से बाहर चला जाता है', 'to the {dam} reservoir, where the model stops': '{dam} जलाशय तक, जहाँ मॉडल रुक जाता है',
  'to a low point with no outlet in the data': 'एक निचले बिंदु तक, जिसका आँकड़ों में कोई निकास नहीं', 'to the edge of the mapped area': 'नक्शे के क्षेत्र के किनारे तक',
  'towns: {names}': 'नगर: {names}', 'dams: {names}': 'बाँध: {names}', 'Within 1 km of its path': 'इसके रास्ते के 1 किमी के भीतर',
  'over-exploited': 'अति-दोहित', critical: 'गंभीर', 'semi-critical': 'अर्ध-गंभीर', safe: 'सुरक्षित', saline: 'खारा', 'not assessed': 'आकलन नहीं',
  'A terrain-based estimate from the FABDEM elevation model (about 90 m), not a measurement. It follows where the land slopes and counts only streams draining 10 km² or more. It does not know about pumping, drains or canals, or how dams are run, and does not follow water through a dam. It shows where water comes from and goes, not how much arrives, and not pollution or flooding. Water from other states is counted only as far as the mapped area reaches.':
    'FABDEM ऊँचाई मॉडल (लगभग 90 मीटर) से ज़मीन की बनावट पर आधारित अनुमान, माप नहीं। यह ज़मीन की ढलान का पीछा करता है और केवल 10 वर्ग किमी या उससे अधिक पानी बहाने वाली धाराएँ गिनता है। यह पंपिंग, नालियों, नहरों या बाँध के संचालन को नहीं जानता, और पानी को बाँध के आर-पार नहीं ले जाता। यह दिखाता है कि पानी कहाँ से आता और कहाँ जाता है, कितना पहुँचता है यह नहीं, और न प्रदूषण या बाढ़। दूसरे राज्यों से आने वाला पानी केवल नक्शे के क्षेत्र की सीमा तक गिना गया है।',
  'FABDEM V1-2 (University of Bristol, CC BY-NC-SA 4.0): water paths and catchments, a modelled estimate': 'FABDEM V1-2 (University of Bristol, CC BY-NC-SA 4.0): पानी के रास्ते और जलग्रहण क्षेत्र, मॉडल से अनुमान',
  'India-WRIS: rivers, basins, canals': 'India-WRIS: नदियाँ, बेसिन, नहरें', 'National Register of Large Dams (CWC): dams as published': 'राष्ट्रीय बड़े बाँध रजिस्टर (CWC): बाँध जैसे प्रकाशित',
  'Central Ground Water Board 2025: block ratings': 'केंद्रीय भूजल बोर्ड 2025: ब्लॉक श्रेणियाँ', 'ESA WorldCover 2021, counted by Vayu Gati': 'ESA WorldCover 2021, वायु गति की गिनती',
}

const NAMES: Record<string, string> = {
  'Over-exploited': 'अति-दोहित', Critical: 'गंभीर', 'Semi-critical': 'अर्ध-गंभीर', Safe: 'सुरक्षित', Saline: 'खारा', 'Not assessed': 'आकलन नहीं',
}
const COVER: Record<string, string> = {
  'Tree cover': 'वृक्ष आवरण', Shrubland: 'झाड़ी भूमि', Grassland: 'घास भूमि', Cropland: 'खेती', 'Built-up': 'निर्मित क्षेत्र', 'Bare / sparse vegetation': 'बंजर या विरल वनस्पति', 'Permanent water': 'स्थायी पानी', 'Herbaceous wetland': 'शाकीय आर्द्र भूमि',
}

/** A list of rivers and streams as the card says it: "4 major rivers (A, B) and 47 smaller streams". */
const crossList = (s: string): string | null => {
  const parts = /^(.*\)) and (\d+ smaller .+)$/.exec(s)
  if (parts) { const a = crossList(parts[1]); const b = crossList(parts[2]); return a && b ? `${a} और ${b}` : null }
  let m = s.match(/^(?:the|(\d+)) major (?:river|rivers) \((.+?)(?: and (\d+) more)?\)$/)
  if (m) return `${m[1] ? `${m[1]} प्रमुख नदियाँ` : 'प्रमुख नदी'} (${m[2]}${m[3] ? ` और ${m[3]} अन्य` : ''})`
  m = s.match(/^(\d+) smaller (?:stream|streams)$/)
  return m ? `${m[1]} छोटी धाराएँ` : null
}
const blockCountsHi = (s: string): string | null => {
  const out: string[] = []
  for (const part of s.split(', ')) {
    const m = part.match(/^(\d+) (over-exploited|critical|semi-critical|safe|saline|not assessed)$/)
    if (!m) return null
    out.push(`${m[1]} ${HI_WATER[m[2]]}`)
  }
  return out.join(', ')
}
const coverHi = (s: string): string | null => {
  const out: string[] = []
  for (const part of s.split(', ')) {
    const m = part.match(/^(.+?) ([\d.]+)%$/)
    if (!m || !COVER[m[1]]) return null
    out.push(`${COVER[m[1]]} ${m[2]}%`)
  }
  return out.join(', ')
}
const basinHi = (s: string): string | null => {
  const out: string[] = []
  for (const part of s.split('; ')) {
    const bits = part.split(', ').map((b) => {
      const m = b.match(/^(.+) (sub-basin|basin)$/)
      return m ? `${m[1]} ${m[2] === 'basin' ? 'बेसिन' : 'उप-बेसिन'}` : null
    })
    if (bits.some((b) => b == null)) return null
    out.push(bits.join(', '))
  }
  return out.join('; ')
}
/** One part of a dam's line: "on Barakar", "376.95 million m³ stored when full", "30 m high", "built 1953", "land draining to it about 936 km² (modelled)". */
const damPartHi = (p: string): string => {
  let m = p.match(/^on (.+)$/)
  if (m) return `${m[1]} पर`
  if ((m = p.match(/^([\d.,]+) million m³ stored when full$/))) return `भरे होने पर ${m[1]} मिलियन घन मीटर`
  if ((m = p.match(/^([\d.,]+) m high$/))) return `${m[1]} मीटर ऊँचा`
  if ((m = p.match(/^built (\d{4})$/))) return `${m[1]} में बना`
  if ((m = p.match(/^land draining to it about ([\d.,]+) km² \(modelled\)$/))) return `इस तक पानी भेजने वाली ज़मीन लगभग ${m[1]} वर्ग किमी (मॉडल से)`
  return p
}

/** Phrases with numbers and names in them. `end` turns how far a stream goes into Hindi (translate.ts). */
const SRC_NAMES = 'Tap water \\(treated\\)|Tap water \\(untreated\\)|Covered well|Uncovered well|Hand pump|Tube well or borehole|Spring|River or canal|Tank, pond or lake'
const stationsHi = (s: string): string | null => {
  const parts = [...s.matchAll(/(ground water level wells|rainfall gauges|water quality stations|reservoir stations): ([\d,]+)/g)]
  return parts.length ? parts.map((m) => `${HI_WATER[m[1]]}: ${m[2]}`).join(', ') : null
}
const sourcesHi = (s: string): string => s.replace(new RegExp(`(${SRC_NAMES}) ([\\d,]+)`, 'g'), (_, name: string, n: string) => `${name === 'Hand pump' ? 'हैंडपंप' : HI_WATER[name] ?? name} ${n}`)

/** What translate.ts lends the patterns: how far a stream goes, the name of an area, and a count of towns, villages and the like. */
export interface WaterTools { end: (e: string) => string | null; name: (n: string) => string; counted: (c: string) => string | null }

export const PATTERNS_WATER: [RegExp, (m: RegExpMatchArray, t: WaterTools) => string | null][] = [
  [/^(\d+) in · (\d+) out$/, (m) => `${m[1]} अंदर · ${m[2]} बाहर`],
  [/^at least ([\d,.]+) km²$/, (m) => `कम से कम ${m[1]} वर्ग किमी`],
  [/^largest ([\d,.]+) km²$/, (m) => `सबसे बड़ी ${m[1]} वर्ग किमी`],
  [/^([\d,.]+) million m³$/, (m) => `${m[1]} मिलियन घन मी`],
  [/^(\d+) projects$/, (m) => `${m[1]} परियोजनाएँ`],
  [/^and (\d+) more projects$/, (m) => `और ${m[1]} परियोजनाएँ`],
  [/^(\d+) in the area(?:, (\d+) on the land above)?$/, (m) => `${m[1]} इलाके में${m[2] ? `, ${m[2]} ऊपर की ज़मीन पर` : ''}`],
  [/^(\d+) on the land above$/, (m) => `${m[1]} ऊपर की ज़मीन पर`],
  [/^([\d,]+) of ([\d,]+)$/, (m) => `${m[2]} में से ${m[1]}`],
  [/^([\d.]+) mg\/l · priority (III|IV|V)$/, (m) => `${m[1]} मिग्रा/ली · प्राथमिकता ${m[2]}`],
  [/^The (smaller|smallest) of the major rivers are left out of the drawing: (\d+) in(?:, (\d+) out)?(?:\.|)$/, (m) => `${m[1] === 'smaller' ? 'छोटी' : 'सबसे छोटी'} प्रमुख नदियाँ चित्र में छोड़ दी गई हैं: ${m[2]} अंदर${m[3] ? `, ${m[3]} बाहर` : ''}।`],
  [/^The (smaller|smallest) of the major rivers are left out of the drawing: (\d+) out\.$/, (m) => `${m[1] === 'smaller' ? 'छोटी' : 'सबसे छोटी'} प्रमुख नदियाँ चित्र में छोड़ दी गई हैं: ${m[2]} बाहर।`],
  [/^(.+) gets surface water from (about |at least )([\d,.]+) km² of land outside it, brought in by (.+?)\.(?: Water leaves it by (.+)\.)?$/, (m, t) => {
    const a = crossList(m[4])
    const b = m[5] ? crossList(m[5]) : ''
    return a == null || b == null ? null : `${t.name(m[1])} को सतही पानी बाहर की ${m[2].trim() === 'at least' ? 'कम से कम' : 'लगभग'} ${m[3]} वर्ग किमी ज़मीन से मिलता है, जिसे ${a} लाती हैं।${b ? ` पानी ${b} से बाहर निकलता है।` : ''}`
  }],
  [/^In the model no stream of any size enters (.+) from outside: the water that reaches it falls on it\.(?: Water leaves it by (.+)\.)?$/, (m, t) => {
    const b = m[2] ? crossList(m[2]) : ''
    return b == null ? null : `मॉडल में किसी भी आकार की कोई धारा ${t.name(m[1])} में बाहर से नहीं आती: जो पानी इस तक पहुँचता है वह इसी पर गिरता है।${b ? ` पानी ${b} से बाहर निकलता है।` : ''}`
  }],
  [/^Where does (.+)’s water come from\?$/, (m, t) => `${t.name(m[1])} का पानी कहाँ से आता है?`],
  [/^(?:(?:ground water level wells|rainfall gauges|water quality stations|reservoir stations): [\d,]+)(?:, .+)*$/, (m) => stationsHi(m[0])],
  [/^([\d,]+) tested: ([\d,]+) over the fluoride limit, ([\d,]+) over the nitrate limit$/, (m) => `${m[1]} जाँचे गए: ${m[2]} फ्लोराइड की सीमा से ऊपर, ${m[3]} नाइट्रेट की सीमा से ऊपर`],
  [/^(.+) \(of ([\d,]+) villages with a record\)$/, (m) => `${sourcesHi(m[1])} (रिकॉर्ड वाले ${m[2]} गाँवों में से)`],
  [/^(.+); highest BOD ([\d.]+) mg\/l; priority (III|IV|V)$/, (m) => `${HI_WATER[m[1]] ?? m[1]}; सबसे अधिक BOD ${m[2]} मिग्रा/ली; प्राथमिकता ${m[3]}`],
  [/^(\d+) smaller (?:stream|streams)$/, (m) => `${m[1]} छोटी धाराएँ`],
  [/^(?:(runs along or across the border in several places|crosses the border (\d+) times); )?(the largest|up to) about ([\d.,]+) km² drained (where it enters|as it leaves)$/, (m) => {
    const border = m[1] ? (m[2] ? `सीमा को ${m[2]} बार पार करती है; ` : 'सीमा के साथ या उसे कई जगह पार करती है; ') : ''
    return `${border}${m[3] === 'the largest' ? 'सबसे बड़ी' : 'अधिकतम'} लगभग ${m[4]} वर्ग किमी का पानी ${m[5] === 'as it leaves' ? 'निकलते समय' : 'प्रवेश के समय'}`
  }],
  [/^(\d+) (?:block|blocks): (.+)$/, (m) => { const c = blockCountsHi(m[2]); return c == null ? null : `${m[1]} ब्लॉक: ${c}` }],
  [/^Rated over-exploited: (.+?)(?: and (\d+) more)?\.$/, (m) => `अति-दोहित श्रेणी में: ${m[1]}${m[2] ? ` और ${m[2]} अन्य` : ''}।`],
  [/^(?:Tree cover|Shrubland|Grassland|Cropland|Built-up|Bare \/ sparse vegetation|Permanent water|Herbaceous wetland) [\d.]+%(?:, .+)*$/, (m) => coverHi(m[0])],
  [/^.+ (?:sub-basin|basin)(?:, .+ basin)?(?:; .+)*$/, (m) => basinHi(m[0])],
  [/^(?:on .+|[\d.,]+ million m³ stored when full|[\d.,]+ m high|built \d{4}|land draining to it about [\d.,]+ km² \(modelled\))(?:, .+)*$/, (m) => m[0].split(', ').map(damPartHi).join(', ')],
  [/^Its water runs (.+?)\. (?:Within (\d+) km of that path the map shows (.+)|The map shows nothing within (\d+) km of that path)\.$/, (m, t) => {
    const e = t.end(m[1])
    if (e == null) return null
    if (m[4]) return `इसका पानी ${e}। उस रास्ते के ${m[4]} किमी के भीतर नक्शे में कुछ दर्ज नहीं है।`
    const list = t.counted(m[3])
    return list == null ? null : `इसका पानी ${e}। उस रास्ते के ${m[2]} किमी के भीतर नक्शे में ${list} हैं।`
  }],
  [/^The largest (stream|\d+ streams) that leave the area, followed downstream \(the blue-edged lines on the map\)\.$/, (m) => `इलाके से निकलने वाली ${m[1] === 'stream' ? 'सबसे बड़ी धारा' : `सबसे बड़ी ${m[1].split(' ')[0]} धाराएँ`}, नीचे की ओर पीछा करते हुए (नक्शे पर नीली किनारी वाली रेखाएँ)।`],
  [/^The land inside the blue area sends its water into the area( \(and more beyond the mapped area\))?\.$/, (m) => `नीले क्षेत्र के भीतर की ज़मीन अपना पानी इलाके में भेजती है${m[1] ? ' (और नक्शे के क्षेत्र से बाहर की भी)' : ''}।`],
  [/^A terrain-based estimate from FABDEM \(about 90 m\), not a measurement\. It follows where the land slopes and counts only streams draining 10 km² or more; it does not know about pumping, drains, canals or how dams are run\. River names are India-WRIS\. (The land above the area runs off the edge of the mapped box, so the area counted is a minimum\. )?Streams are placed on a 90 m grid, so where they cross the border can be off by a cell or two\.$/, (m) =>
    `FABDEM (लगभग 90 मीटर) से ज़मीन की बनावट पर आधारित अनुमान, माप नहीं। यह ज़मीन की ढलान का पीछा करता है और केवल 10 वर्ग किमी या उससे अधिक पानी बहाने वाली धाराएँ गिनता है; यह पंपिंग, नालियों, नहरों या बाँध के संचालन को नहीं जानता। नदियों के नाम India-WRIS से हैं। ${m[1] ? 'इलाके के ऊपर की ज़मीन नक्शे के डिब्बे के बाहर तक जाती है, इसलिए गिना गया क्षेत्र न्यूनतम है। ' : ''}धाराएँ 90 मीटर के ग्रिड पर रखी गई हैं, इसलिए सीमा पार करने की जगह एक-दो खानों तक इधर-उधर हो सकती है।`],
]

/** Names of the block ratings, for the report. */
export const BLOCK_CLASS_HI = NAMES
