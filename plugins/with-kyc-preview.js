const { withMainApplication, withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');
module.exports = function withKycPreview(config) {
  config = withMainApplication(config, value => {
    if (!value.modResults.contents.includes('add(KycPdfPackage())')) {
      value.modResults.contents = value.modResults.contents.replace('PackageList(this).packages.apply {', 'PackageList(this).packages.apply {\n          add(KycPdfPackage())');
      if (!value.modResults.contents.includes('add(KycPdfPackage())')) throw new Error('Cannot register private PDF preview package');
    }
    return value;
  });
  return withDangerousMod(config, ['android', async value => {
    const destination = path.join(value.modRequest.platformProjectRoot, 'app/src/main/java/com/magicghar/crm');
    fs.mkdirSync(destination, { recursive: true });
    fs.copyFileSync(path.join(__dirname, 'kyc-preview/KycPdfPackage.kt'), path.join(destination, 'KycPdfPackage.kt'));
    return value;
  }]);
};
