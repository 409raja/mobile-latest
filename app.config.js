const fs = require('fs');
const path = require('path');
module.exports = ({ config }) => {
  const projectId = process.env.EXPO_PROJECT_ID || config.extra?.eas?.projectId;
  const googleServices = process.env.GOOGLE_SERVICES_JSON || './google-services.json';
  const hasGoogleServices = fs.existsSync(path.resolve(__dirname, googleServices));
  return { ...config, plugins: [...(config.plugins || []), ...(config.plugins?.some(item => (Array.isArray(item) ? item[0] : item) === 'expo-notifications') ? [] : [['expo-notifications', { defaultChannel: 'crm-messages', color: '#367CFF' }]])], android: { ...config.android, ...(hasGoogleServices ? { googleServicesFile: googleServices } : {}) }, extra: { ...config.extra, ...(projectId ? { eas: { ...config.extra?.eas, projectId } } : {}) } };
};
