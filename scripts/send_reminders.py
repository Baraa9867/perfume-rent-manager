"""فحص مواعيد إيجارات أفرع العطور وإرسال إشعار تلقائي عبر WhatsApp (CallMeBot) أو Telegram."""

import calendar
import datetime
import json
import os
import sys
import urllib.parse
import urllib.request
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_FILE = BASE_DIR / "data" / "rents_2027.json"

DAYS_BEFORE = int(os.environ.get("REMIND_DAYS_BEFORE", "5"))
[22/12/2026 05:22] MaMy: on:
  schedule:
    # 10:00 صباحاً بتوقيت دمشق (UTC+3)
    - cron: '0 7 * * *'
    # 8:00 مساءً بتوقيت دمشق (UTC+3)
    - cron: '0 17 * * *'
  workflow_dispatch:
    inputs:
      test_send:
        description: 'إرسال رسالة تجريبية'
        required: false
        default: true
        type: boolean
[22/12/2026 05:32] MaMy: import calendar
from datetime import datetime, timedelta, timezone
import os
import sys

# توقيت دمشق (UTC+3)
DAMASCUS_TZ = timezone(timedelta(hours=3))
now = datetime.now(DAMASCUS_TZ)

# حساب آخر يوم في الشهر الحالي
last_day_of_month = calendar.monthrange(now.year, now.month)[1]
days_left = last_day_of_month - now.day  # 0 يعني آخر يوم بالشهر، 6 يعني قبل 7 أيام

# التحقق هل هو تشغيل تجريبي يدوي (test_send) أم تشغيل تلقائي
is_test = os.getenv("TEST_SEND", "false").lower() == "true"

# إذا لم يكن تشغيلاً تجريبياً، وتبقى أكثر من 6 أيام لنهاية الشهر -> أوقف الإرسال
if not is_test and days_left > 6:
  print(
      f"اليوم {now.strftime('%Y-%m-%d')} — تبقى {days_left} يوم لنهاية الشهر."
      " لن يتم الإرسال الآن."
  )
  sys.exit(0)

print(
    f"اليوم ضمن آخر 7 أيام من الشهر (تبقى {days_left + 1} يوم على الانتهاء)."
    " جاري الإرسال..."
)
# WhatsApp (CallMeBot)
WA_PHONE = os.environ.get("WHATSAPP_PHONE", "").strip()
WA_API_KEY = os.environ.get("WHATSAPP_API_KEY", "").strip()

# Telegram (اختياري)
BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
CHAT_ID = os.environ.get("TELEGRAM_CHAT_ID", "").strip()


def load_payments():
    if not DATA_FILE.exists():
        print(f"Data file not found: {DATA_FILE}")
        return []
    with open(DATA_FILE, "r", encoding="utf-8") as f:
        return json.load(f)


def is_end_of_month_window(today: datetime.date, days_before: int) -> bool:
    last_day = calendar.monthrange(today.year, today.month)[1]
    return (last_day - today.day) < days_before


def parse_date(date_str: str):
    try:
        return datetime.date.fromisoformat(str(date_str).strip())
    except ValueError:
        return None


def send_whatsapp(text: str) -> bool:
    if not WA_PHONE or not WA_API_KEY:
        return False
    phone = WA_PHONE.replace(" ", "").replace("-", "")
    params = urllib.parse.urlencode({
        "phone": phone,
        "text": text,
        "apikey": WA_API_KEY,
    })
    url = f"https://api.callmebot.com/whatsapp.php?{params}"
    try:
        with urllib.request.urlopen(url, timeout=20) as resp:
            print(f"تم إرسال إشعار WhatsApp بنجاح (HTTP {resp.status})")
            return True
    except Exception as exc:
        print(f"فشل إرسال إشعار WhatsApp: {exc}", file=sys.stderr)
        return False


def send_telegram(text: str) -> bool:
    if not BOT_TOKEN or not CHAT_ID:
        return False
    url = f"https://api.telegram.org/bot{BOT_TOKEN}/sendMessage"
    payload = urllib.parse.urlencode({
        "chat_id": CHAT_ID,
        "text": text,
    }).encode("utf-8")
    req = urllib.request.Request(url, data=payload, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            print(f"تم إرسال إشعار Telegram بنجاح (HTTP {resp.status})")
            return True
    except Exception as exc:
        print(f"فشل إرسال إشعار Telegram: {exc}", file=sys.stderr)
        return False


def main():
    tz_damascus = datetime.timezone(datetime.timedelta(hours=3))
    today = datetime.datetime.now(tz_damascus).date()
    payments = load_payments()

    upcoming_lines = []
    for p in payments:
        status = str(p.get("status", "")).strip()
        req_amt = float(p.get("required") or 0)
        ach_amt = float(p.get("achieved") or 0)
        if status == "تم التسديد" or (req_amt > 0 and ach_amt >= req_amt):
            continue

        due = parse_date(p.get("date", ""))
        if not due:
            continue

        days_left = (due - today).days
        if 0 <= days_left <= DAYS_BEFORE:
            rem = req_amt - ach_amt
            amt_txt = f"${rem:,.0f}" if req_amt > 0 else "تحديد المبلغ عند التجديد"
            upcoming_lines.append(
                f"• {p.get('branch')} | {due.isoformat()} (باقي {days_left} يوم) | {p.get('desc')} | المطلوب: {amt_txt}"
            )

    eom_alert = is_end_of_month_window(today, DAYS_BEFORE)
    if not TEST_SEND and not upcoming_lines and not eom_alert:
        print(f"[{today.isoformat()}] لا توجد استحقاقات قريبة خلال {DAYS_BEFORE} أيام ولسنا في آخر {DAYS_BEFORE} أيام من الشهر.")
        return

    parts = [f"تذكير إيجارات أفرع العطور ({today.isoformat()})"]
    if TEST_SEND and not upcoming_lines and not eom_alert:
        parts.append("رسالة تجريبية: الربط يعمل بنجاح!")
    if eom_alert:
        last_day = calendar.monthrange(today.year, today.month)[1]
        parts.append(f"• تنبيه نهاية الشهر: تبقّى {last_day - today.day} يوم على نهاية الشهر الميلادي.")
    if upcoming_lines:
        parts.append("الدفعات/التجديدات القادمة:")
        parts.extend(upcoming_lines)
    parts.append("بعد التسديد، حدّث الحالة إلى «تم التسديد» في data/rents_2027.json لإيقاف التذكير لهذه الدفعة.")

    message = "\n".join(parts)
    print(message)

    sent_any = False
    if WA_PHONE and WA_API_KEY:
        sent_any = send_whatsapp(message) or sent_any
    if BOT_TOKEN and CHAT_ID:
        sent_any = send_telegram(message) or sent_any

    if not (WA_PHONE and WA_API_KEY) and not (BOT_TOKEN and CHAT_ID):
        print("تنبيه: لم يتم ضبط مفاتيح WhatsApp أو Telegram في GitHub Secrets بعد — تم عرض الرسالة في السجل فقط.")
    elif not sent_any:
        sys.exit(1)


if __name__ == "__main__":
    main()
