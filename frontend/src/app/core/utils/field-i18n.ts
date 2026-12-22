export type FieldLang = 'en' | 'mr' | 'hi';

export interface FieldLabelSet {
  myStreet: string;
  startTracking: string;
  presentPending: string;
  supervisorConfirmed: string;
  handoffHint: string;
  unverifiedGap: string;
  disputeReceipt: string;
  startBreak: string;
  endBreak: string;
  onBreak: string;
  faceEnroll: string;
  faceEnrollTitle: string;
  consentText: string;
  submitFive: string;
  pendingApproval: string;
  faceApproved: string;
  retakeRequested: string;
  deviceApproved: string;
  devicePending: string;
  deviceRevoked: string;
  reportLost: string;
  shiftSummary: string;
  targetMet: string;
  minShort: string;
  noAutoDeduction: string;
  inside: string;
  outside: string;
  break: string;
  transfer: string;
  unknown: string;
  requestReview: string;
  chooseLang: string;
  noRoster: string;
  offlineQueued: string;
  syncNow: string;
  online: string;
  offline: string;
  poseStraight: string;
  poseLeft: string;
  poseRight: string;
  poseUp: string;
  poseFront: string;
  capturesReady: string;
  startCamera: string;
  captureNow: string;
  stopCamera: string;
}

export const FIELD_LABELS: Record<FieldLang, FieldLabelSet> = {
  en: {
    myStreet: 'My Street (Today)',
    startTracking: 'Start Tracking',
    presentPending: 'Present / Tracking pending',
    supervisorConfirmed: 'Supervisor confirmed attendance at',
    handoffHint: 'Tap below to verify your street GPS without a second face scan.',
    unverifiedGap: 'Unverified gap so far',
    disputeReceipt: 'Dispute Receipt',
    startBreak: 'Start Break',
    endBreak: 'End Break',
    onBreak: 'Authorized Break Active',
    faceEnroll: 'Request Face Enrollment',
    faceEnrollTitle: 'Request Face Enrollment (5-Pose Sequence)',
    consentText: 'I consent to encrypted face reference storage for attendance verification only. Pending requests cannot authorize check-in until reviewed.',
    submitFive: 'Submit 5 Captures',
    pendingApproval: 'Pending Approval',
    faceApproved: 'Face Approved',
    retakeRequested: 'Retake Requested',
    deviceApproved: 'Phone Approved',
    devicePending: 'Phone Pending Approval',
    deviceRevoked: 'Phone Revoked',
    reportLost: 'Report Lost / Replace Phone',
    shiftSummary: 'Shift Summary (8-Hour Target)',
    targetMet: 'Target Met',
    minShort: 'min short',
    noAutoDeduction: 'Calls for review; no automatic wage deduction.',
    inside: 'Inside',
    outside: 'Outside',
    break: 'Break',
    transfer: 'Transfer',
    unknown: 'Unknown',
    requestReview: 'Request Review / Dispute',
    chooseLang: 'Language',
    noRoster: 'No published street roster entry for today yet.',
    offlineQueued: 'Offline readings queued',
    syncNow: 'Sync Now',
    online: 'Online',
    offline: 'Offline',
    poseStraight: '1. Straight',
    poseLeft: '2. Slightly left',
    poseRight: '3. Slightly right',
    poseUp: '4. Slightly up',
    poseFront: '5. Clear front',
    capturesReady: 'clear captures ready',
    startCamera: 'Open Camera',
    captureNow: 'Capture Frame',
    stopCamera: 'Stop Camera',
  },
  mr: {
    myStreet: 'माझा रस्ता (आज)',
    startTracking: 'ट्रॅकिंग सुरू करा',
    presentPending: 'हजर / ट्रॅकिंग प्रलंबित',
    supervisorConfirmed: 'पर्यवेक्षकांनी हजेरी निश्चित केली वेळ',
    handoffHint: 'दुसऱ्या चेहरा स्कॅनशिवाय रस्त्याचे GPS तपासण्यासाठी खाली दाबा.',
    unverifiedGap: 'आतापर्यंतचा असत्यापित कालावधी',
    disputeReceipt: 'पावतीवर आक्षेप नोंदवा',
    startBreak: 'ब्रेक सुरू करा',
    endBreak: 'ब्रेक संपवा',
    onBreak: 'अधिकृत ब्रेक सुरू आहे',
    faceEnroll: 'चेहरा नोंदणी विनंती',
    faceEnrollTitle: 'चेहरा नोंदणी विनंती (५ फोटो क्रम)',
    consentText: 'फक्त हजेरी पडताळणीसाठी एनक्रिप्टेड चेहरा संदर्भ साठवण्यास मी संमती देतो/देते. मंजुरी मिळेपर्यंत हजेरी अधिकृत होणार नाही.',
    submitFive: '५ फोटो सबमिट करा',
    pendingApproval: 'मंजुरी प्रलंबित',
    faceApproved: 'चेहरा मंजूर',
    retakeRequested: 'पुन्हा फोटो आवश्यक',
    deviceApproved: 'फोन मंजूर',
    devicePending: 'फोन मंजुरी प्रलंबित',
    deviceRevoked: 'फोन रद्द केला',
    reportLost: 'फोन हरवला / बदला',
    shiftSummary: 'शिफ्ट सारांश (८ तास लक्ष्य)',
    targetMet: 'लक्ष्य पूर्ण',
    minShort: 'मिनिटे कमी',
    noAutoDeduction: 'पुनरावलोकन आवश्यक; आपोआप वेतन कपात नाही.',
    inside: 'आत',
    outside: 'बाहेर',
    break: 'ब्रेक',
    transfer: 'बदली',
    unknown: 'अज्ञात',
    requestReview: 'पुनरावलोकन / आक्षेप',
    chooseLang: 'भाषा',
    noRoster: 'आजसाठी कोणतीही प्रकाशित रस्ता ड्यूटी नाही.',
    offlineQueued: 'ऑफलाइन नोंदी रांगेत',
    syncNow: 'आता सिंक करा',
    online: 'ऑनलाइन',
    offline: 'ऑफलाइन',
    poseStraight: '१. सरळ',
    poseLeft: '२. किंचित डावीकडे',
    poseRight: '३. किंचित उजवीकडे',
    poseUp: '४. किंचित वर',
    poseFront: '५. स्पष्ट समोर',
    capturesReady: 'स्पष्ट फोटो तयार',
    startCamera: 'कॅमेरा सुरू करा',
    captureNow: 'फोटो काढा',
    stopCamera: 'कॅमेरा बंद करा',
  },
  hi: {
    myStreet: 'मेरी सड़क (आज)',
    startTracking: 'ट्रैकिंग शुरू करें',
    presentPending: 'उपस्थित / ट्रैकिंग लंबित',
    supervisorConfirmed: 'पर्यवेक्षक ने उपस्थिति की पुष्टि की समय',
    handoffHint: 'बिना दूसरे फेस स्कैन के सड़क GPS सत्यापित करने के लिए नीचे टैप करें।',
    unverifiedGap: 'अब तक का असत्यापित अंतराल',
    disputeReceipt: 'रसीद पर आपत्ति करें',
    startBreak: 'ब्रेक शुरू करें',
    endBreak: 'ब्रेक समाप्त करें',
    onBreak: 'अधिकृत ब्रेक सक्रिय है',
    faceEnroll: 'चेहरा पंजीकरण अनुरोध',
    faceEnrollTitle: 'चेहरा पंजीकरण अनुरोध (5 फोटो क्रम)',
    consentText: 'मैं केवल उपस्थिति सत्यापन के लिए एन्क्रिप्टेड चेहरा संदर्भ संग्रहण की सहमति देता/देती हूँ। समीक्षा तक लंबित अनुरोध से चेक-इन नहीं होगा।',
    submitFive: '5 कैप्चर जमा करें',
    pendingApproval: 'स्वीकृति लंबित',
    faceApproved: 'चेहरा स्वीकृत',
    retakeRequested: 'पुनः कैप्चर अनुरोध',
    deviceApproved: 'फ़ोन स्वीकृत',
    devicePending: 'फ़ोन स्वीकृति लंबित',
    deviceRevoked: 'फ़ोन निरस्त',
    reportLost: 'फ़ोन खो गया / बदलें',
    shiftSummary: 'शिफ्ट सारांश (8 घंटे लक्ष्य)',
    targetMet: 'लक्ष्य पूर्ण',
    minShort: 'मिनट कम',
    noAutoDeduction: 'समीक्षा आवश्यक; स्वचालित वेतन कटौती नहीं।',
    inside: 'अंदर',
    outside: 'बाहर',
    break: 'ब्रेक',
    transfer: 'स्थानांतरण',
    unknown: 'अज्ञात',
    requestReview: 'समीक्षा / विवाद अनुरोध',
    chooseLang: 'भाषा',
    noRoster: 'आज के लिए कोई प्रकाशित सड़क रोस्टर उपलब्ध नहीं है।',
    offlineQueued: 'ऑफ़लाइन रीडिंग कतार में',
    syncNow: 'अभी सिंक करें',
    online: 'ऑनलाइन',
    offline: 'ऑफ़लाइन',
    poseStraight: '1. सीधा',
    poseLeft: '2. थोड़ा बाएँ',
    poseRight: '3. थोड़ा दाएँ',
    poseUp: '4. थोड़ा ऊपर',
    poseFront: '5. स्पष्ट सामने',
    capturesReady: 'स्पष्ट कैप्चर तैयार',
    startCamera: 'कैमरा खोलें',
    captureNow: 'कैप्चर करें',
    stopCamera: 'कैमरा बंद करें',
  },
};
