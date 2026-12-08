// আলাদা প্রসেসে APK স্ক্যান: দূষিত ফাইলে পার্সার ক্র্যাশ/আটকে গেলেও স্টোর সার্ভার বাঁচে।
import { scanApk } from './scan.js';
const f = process.argv[2];
scanApk(f).then(r => { process.stdout.write(JSON.stringify(r)); }).catch(e => { process.stdout.write(JSON.stringify({ fatal: true, errors: ['স্ক্যান ব্যর্থ: ' + e.message] })); });
