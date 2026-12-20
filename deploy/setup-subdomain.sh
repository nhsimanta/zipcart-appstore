#!/usr/bin/env bash
# চলমান AWS সার্ভারে (যেখানে ZipCart আগে থেকে চলছে) অ্যাপ-স্টোরকে আলাদা সাব-ডোমেইনে চালু করে।
# বিদ্যমান সাইটের nginx কনফিগ, পোর্ট (৩০০০) বা ডেটাবেসে হাত দেয় না। আবার চালালে ক্ষতি নেই।
#   STORE_HOST=store.zipcart.com.bd CERT_EMAIL=you@example.com bash deploy/setup-subdomain.sh
# শর্ত: DNS-এ STORE_HOST-এর A রেকর্ড এই সার্ভারের IP-তে পৌঁছেছে; Node 20+ ও pm2 ও nginx আছে।
set -euo pipefail
HOST="${STORE_HOST:?STORE_HOST দিন, যেমন store.zipcart.com.bd}"
EMAIL="${CERT_EMAIL:?CERT_EMAIL দিন (সার্টিফিকেট-নোটিসের ই-মেইল)}"
APP="$(cd "$(dirname "$0")/.." && pwd)"; DATA=/var/lib/zipcart-store; ENVF=/etc/zipcart-store.env
need() { command -v "$1" >/dev/null || { echo "✗ $1 নেই"; exit 1; }; }
need node; need pm2; need nginx
node -e 'process.exit(+process.versions.node.split(".")[0]>=20?0:1)' || { echo "✗ Node ২০+ দরকার"; exit 1; }
getent hosts "$HOST" >/dev/null || { echo "✗ $HOST-এর DNS এখনো মেলেনি — আগে A রেকর্ড দিন"; exit 1; }
if ss -ltn | grep -q ':4100 ' && ! pm2 describe zipcart-store >/dev/null 2>&1; then echo "✗ পোর্ট ৪১০০ অন্য কিছু ব্যবহার করছে"; exit 1; fi

echo "==> ডেটা-ফোল্ডার $DATA (স্বাক্ষর-কী, ক্যাটালগ, APK — git pull-এ মুছবে না)"
sudo mkdir -p "$DATA" && sudo chown "$(id -un)":"$(id -gn)" "$DATA" && chmod 700 "$DATA"

echo "==> গোপন মান $ENVF"
if [ ! -f "$ENVF" ]; then
  KEY="$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-24)"
  sudo tee "$ENVF" >/dev/null <<ENV
ADMIN_KEY=$KEY
STORE_DATA=$DATA
STORE_ORIGIN=https://$HOST
MAX_APK_MB=300
ENV
  sudo chown "$(id -un)" "$ENVF"; chmod 600 "$ENVF"
  echo "  ADMIN_KEY বানানো হয়েছে — দেখতে:  grep ADMIN_KEY $ENVF   (নিরাপদে সংরক্ষণ করুন, চ্যাটে দেবেন না)"
else echo "  আছে — অপরিবর্তিত"; fi

echo "==> nginx server block (আলাদা ফাইল)"
sudo sed "s/STORE_HOST/$HOST/g" "$APP/deploy/nginx-store.conf" | sudo tee /etc/nginx/sites-available/zipcart-store >/dev/null
sudo ln -sf /etc/nginx/sites-available/zipcart-store /etc/nginx/sites-enabled/zipcart-store
sudo nginx -t && sudo systemctl reload nginx

echo "==> অ্যাপ চালু (pm2)"
cd "$APP"; pm2 describe zipcart-store >/dev/null 2>&1 && pm2 reload deploy/ecosystem.config.cjs --update-env || pm2 start deploy/ecosystem.config.cjs
pm2 save >/dev/null
ok=0; for i in $(seq 1 15); do curl -fsS http://127.0.0.1:4100/api/store-key >/dev/null 2>&1 && { ok=1; break; }; sleep 2; done
if [ $ok = 1 ]; then echo "  ✓ অ্যাপ সাড়া দিচ্ছে"; else
  echo "✗ ৩০ সেকেন্ডেও অ্যাপ সাড়া দিল না। pm2 লগ:"; pm2 logs zipcart-store --lines 40 --nostream 2>&1 | tail -60
  echo "  (Node: $(node -v)) — ঠিক করে আবার চালান; স্ক্রিপ্ট নিরাপদে পুনরায় চালানো যায়"; exit 1
fi

echo "==> HTTPS (Let's Encrypt)"
command -v certbot >/dev/null || sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d "$HOST" --non-interactive --agree-tos -m "$EMAIL" --redirect
curl -fsS "https://$HOST/api/store-key" | head -c 200; echo
echo; echo "✓ চালু: https://$HOST     অ্যাডমিন: https://$HOST/admin.html"
echo "  স্টোরের কী-র ফিঙ্গারপ্রিন্ট (অ্যাপ বিল্ডে STORE_KEY_FP): curl -s https://$HOST/api/store-key"
echo "  ⚠ $DATA/store-key.pem ব্যাকআপ নিন — হারালে সব অ্যাপের স্বাক্ষর অচল হবে"
