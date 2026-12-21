"""تطبيق سطح مكتب محلي (دون متصفح ودون إنترنت) لإدارة وتحليل إيجارات أفرع العطور 2027."""

import csv
import json
import os
import tkinter as tk
from tkinter import messagebox, ttk

DATA_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "perfume_rent_data_2027.json")

NAVY = "#1B365D"
SLATE = "#2C5282"
BG_LIGHT = "#F1F5F9"
CARD_BG = "#FFFFFF"
GREEN = "#059669"
ROSE = "#E11D48"
SKY = "#0284C7"
AMBER = "#D97706"

DEFAULT_PAYMENTS = [
    {"id": 1, "branch": "الغوطة", "date": "2027-02-01", "desc": "تكملة إيجار شهر شباط", "required": 500, "achieved": 0, "status": "لم يبدأ", "note": "دفعة شباط 2027"},
    {"id": 2, "branch": "الدبلان", "date": "2027-02-10", "desc": "الدفعة الأخيرة من العقد السنوي", "required": 2400, "achieved": 0, "status": "لم يبدأ", "note": "نظام الدفع كل 3 أشهر"},
    {"id": 3, "branch": "ترانس", "date": "2027-02-26", "desc": "دفعة إيجار", "required": 4000, "achieved": 0, "status": "لم يبدأ", "note": "ضمن استحقاق شهر 2 (الإجمالي 6,900$)"},
    {"id": 4, "branch": "الغوطة", "date": "2027-03-01", "desc": "إيجار شهري (محاولة شهرية)", "required": 0, "achieved": 0, "status": "قيد التحقيق", "note": "أدخل المبلغ الشهري عند الاتفاق"},
    {"id": 5, "branch": "الدبلان", "date": "2027-05-10", "desc": "تجديد العقد + إيجار 3 أشهر", "required": 2400, "achieved": 0, "status": "لم يبدأ", "note": "ربع سنوي (شهر 5)"},
    {"id": 6, "branch": "الحضارة", "date": "2027-05-13", "desc": "تجديد العقد ودفع الإيجار السنوي", "required": 9600, "achieved": 0, "status": "لم يبدأ", "note": "الإيجار دون أي زيادة (ش5 = 12,000$)"},
    {"id": 7, "branch": "الغوطة", "date": "2027-06-01", "desc": "تجديد عقد المحل", "required": 0, "achieved": 0, "status": "قيد التحقيق", "note": "أدخل قيمة التجديد عند الاتفاق"},
    {"id": 8, "branch": "الدبلان", "date": "2027-08-10", "desc": "دفعة إيجار ربع سنوية (3 أشهر)", "required": 2400, "achieved": 0, "status": "لم يبدأ", "note": "استحقاق كل 3 أشهر"},
    {"id": 9, "branch": "الدبلان", "date": "2027-11-10", "desc": "دفعة إيجار ربع سنوية (3 أشهر)", "required": 2400, "achieved": 0, "status": "لم يبدأ", "note": "استحقاق كل 3 أشهر"},
    {"id": 10, "branch": "ترانس", "date": "2027-11-26", "desc": "تجديد العقد مع دفع الإيجار السنوي", "required": 0, "achieved": 0, "status": "قيد التحقيق", "note": "أدخل قيمة الإيجار السنوي عند التجديد"},
]

BRANCH_META = {
    "ترانس": ("دفعة + تجديد سنوي", "2027-11-26", "دفعة 4,000$ في 26/2/2027 وتجديد سنوي في 26/11/2027"),
    "الحضارة": ("سنوي (دون زيادة)", "2027-05-13", "قيمة الإيجار السنوي 9,600$ دون أي زيادة"),
    "الدبلان": ("كل 3 أشهر", "2027-05-10", "الدفعة الأخيرة 2,400$ في 10/2 وتجديد في 10/5 ثم كل 3 أشهر"),
    "الغوطة": ("شهري (قيد التعديل)", "2027-06-01", "500$ تكملة شباط في 1/2 ومحاولة تثبيت شهري من شهر 3"),
}

MONTH_NAMES = [
    "يناير (ش1)", "فبراير (ش2)", "مارس (ش3)", "أبريل (ش4)",
    "مايو (ش5)", "يونيو (ش6)", "يوليو (ش7)", "أغسطس (ش8)",
    "سبتمبر (ش9)", "أكتوبر (ش10)", "نوفمبر (ش11)", "ديسمبر (ش12)",
]


def fmt_money(val):
    return f"${int(round(val)):,}"


def fmt_pct(ach, req):
    if req <= 0:
        return "0.0%"
    return f"{(ach / req) * 100:.1f}%"


def month_from_date(date_str):
    try:
        return int(str(date_str).split("-")[1])
    except (IndexError, ValueError):
        return 0


class RentManagerApp(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("نظام إدارة وتحليل إيجارات أفرع العطور — 2027 (محلي بالكامل)")
        self.geometry("1200x760")
        self.minsize(980, 650)
        self.configure(bg=BG_LIGHT)

        self.payments = self.load_data()
        self.selected_id = None

        self._build_styles()
        self._build_header()
        self._build_kpis()
        self._build_tabs()
        self.refresh_all()

    def load_data(self):
        if os.path.exists(DATA_FILE):
            try:
                with open(DATA_FILE, "r", encoding="utf-8") as f:
                    data = json.load(f)
                if isinstance(data, list) and data:
                    return data
            except (OSError, json.JSONDecodeError):
                pass
        return [dict(row) for row in DEFAULT_PAYMENTS]

    def save_data(self):
        try:
            with open(DATA_FILE, "w", encoding="utf-8") as f:
                json.dump(self.payments, f, ensure_ascii=False, indent=2)
        except OSError:
            pass

    def _build_styles(self):
        style = ttk.Style(self)
        style.theme_use("clam")
        style.configure("TNotebook", background=BG_LIGHT, borderwidth=0)
        style.configure("TNotebook.Tab", font=("Segoe UI", 10, "bold"), padding=[14, 8])
        style.map("TNotebook.Tab", background=[("selected", NAVY)], foreground=[("selected", "white")])
        style.configure("Treeview", font=("Segoe UI", 10), rowheight=28)
        style.configure("Treeview.Heading", font=("Segoe UI", 10, "bold"), background=NAVY, foreground="white")

    def _build_header(self):
        hdr = tk.Frame(self, bg=NAVY, pady=12, padx=16)
        hdr.pack(fill="x")

        btn_frame = tk.Frame(hdr, bg=NAVY)
        btn_frame.pack(side="left")

        tk.Button(btn_frame, text="+ إضافة دفعة", bg=GREEN, fg="white", font=("Segoe UI", 10, "bold"),
                  relief="flat", padx=12, pady=6, cursor="hand2", command=self.add_row).pack(side="left", padx=4)
        tk.Button(btn_frame, text="تصدير CSV", bg=SKY, fg="white", font=("Segoe UI", 10, "bold"),
                  relief="flat", padx=12, pady=6, cursor="hand2", command=self.export_csv).pack(side="left", padx=4)
        tk.Button(btn_frame, text="استعادة الافتراضي", bg="#475569", fg="white", font=("Segoe UI", 10, "bold"),
                  relief="flat", padx=12, pady=6, cursor="hand2", command=self.reset_data).pack(side="left", padx=4)

        title_frame = tk.Frame(hdr, bg=NAVY)
        title_frame.pack(side="right")
        tk.Label(title_frame, text="نظام إدارة وتحليل إيجارات أفرع العطور — 2027", bg=NAVY, fg="white",
                 font=("Segoe UI", 15, "bold"), anchor="e").pack(anchor="e")
        tk.Label(title_frame, text="تطبيق محلي بالكامل (دون متصفح) — عدّل أي دفعة أو اضغط «تم التسديد» للتحديث الفوري",
                 bg=NAVY, fg="#CBD5E1", font=("Segoe UI", 9), anchor="e").pack(anchor="e")

    def _build_kpis(self):
        kpi_wrap = tk.Frame(self, bg=BG_LIGHT, padx=16, pady=12)
        kpi_wrap.pack(fill="x")
        for i in range(4):
            kpi_wrap.columnconfigure(i, weight=1, uniform="kpi")

        self.kpi_labels = {}
        cards = [
            ("pct", "نسبة التحقيق الكلية", SKY, "النسبة المئوية للإنجاز"),
            ("rem", "إجمالي المتبقي", ROSE, "المطلوب ناقص المحقق"),
            ("ach", "إجمالي المحقق / المدفوع", GREEN, "المبالغ المسددة أو المجمّعة"),
            ("req", "إجمالي المطلوب (2027)", NAVY, "مجموع الالتزامات المجدولة"),
        ]
        for col, (key, title, color, sub) in enumerate(cards):
            card = tk.Frame(kpi_wrap, bg=CARD_BG, bd=1, relief="solid", padx=14, pady=10)
            card.grid(row=0, column=col, sticky="nsew", padx=5)
            tk.Label(card, text=title, bg=CARD_BG, fg="#64748B", font=("Segoe UI", 9, "bold"), anchor="e").pack(fill="x")
            lbl = tk.Label(card, text="$0", bg=CARD_BG, fg=color, font=("Segoe UI", 18, "bold"), anchor="e")
            lbl.pack(fill="x", pady=(2, 2))
            tk.Label(card, text=sub, bg=CARD_BG, fg="#94A3B8", font=("Segoe UI", 8), anchor="e").pack(fill="x")
            self.kpi_labels[key] = lbl

    def _build_tabs(self):
        self.notebook = ttk.Notebook(self)
        self.notebook.pack(fill="both", expand=True, padx=16, pady=(0, 14))

        # Tab 1: Payments
        self.tab_pay = tk.Frame(self.notebook, bg=CARD_BG)
        self.notebook.add(self.tab_pay, text="جدول الدفعات (تعديل مباشر)")
        self._build_payments_tab()

        # Tab 2: Monthly
        self.tab_month = tk.Frame(self.notebook, bg=CARD_BG)
        self.notebook.add(self.tab_month, text="التحليل الشهري والنسب")
        self._build_monthly_tab()

        # Tab 3: Branches
        self.tab_branch = tk.Frame(self.notebook, bg=BG_LIGHT)
        self.notebook.add(self.tab_branch, text="ملخص الأفرع والعقود")

    def _build_payments_tab(self):
        # Filter & Quick Edit Bar
        top_bar = tk.Frame(self.tab_pay, bg="#F8FAFC", padx=10, pady=8)
        top_bar.pack(fill="x")

        tk.Label(top_bar, text="الفرع:", bg="#F8FAFC", font=("Segoe UI", 9, "bold")).pack(side="right", padx=(6, 4))
        self.filter_branch = ttk.Combobox(top_bar, values=["الكل", "ترانس", "الحضارة", "الدبلان", "الغوطة"], state="readonly", width=12)
        self.filter_branch.set("الكل")
        self.filter_branch.pack(side="right", padx=4)
        self.filter_branch.bind("<<ComboboxSelected>>", lambda e: self.refresh_payments_tree())

        tk.Label(top_bar, text="الشهر:", bg="#F8FAFC", font=("Segoe UI", 9, "bold")).pack(side="right", padx=(12, 4))
        self.filter_month = ttk.Combobox(top_bar, values=["الكل"] + [str(i) for i in range(1, 13)], state="readonly", width=8)
        self.filter_month.set("الكل")
        self.filter_month.pack(side="right", padx=4)
        self.filter_month.bind("<<ComboboxSelected>>", lambda e: self.refresh_payments_tree())

        tk.Button(top_bar, text="حذف الصف المحدد", bg=ROSE, fg="white", font=("Segoe UI", 9, "bold"),
                  relief="flat", padx=10, pady=4, cursor="hand2", command=self.delete_selected).pack(side="left", padx=4)
        tk.Button(top_bar, text="✓ تم التسديد (بضغطة زر)", bg=GREEN, fg="white", font=("Segoe UI", 9, "bold"),
                  relief="flat", padx=12, pady=4, cursor="hand2", command=self.mark_selected_paid).pack(side="left", padx=4)

        # Treeview
        cols = ("note", "status", "pct", "rem", "ach", "req", "desc", "date", "branch", "id")
        tree_wrap = tk.Frame(self.tab_pay)
        tree_wrap.pack(fill="both", expand=True, padx=10, pady=6)

        self.tree = ttk.Treeview(tree_wrap, columns=cols, show="headings", selectmode="browse")
        headers = {
            "id": "#",
            "branch": "الفرع",
            "date": "التاريخ",
            "desc": "البيان",
            "req": "المطلوب ($)",
            "ach": "المحقق ($)",
            "rem": "المتبقي ($)",
            "pct": "نسبة التحقيق",
            "status": "الحالة",
            "note": "ملاحظات",
        }
        widths = {"id": 35, "branch": 80, "date": 95, "desc": 190, "req": 95, "ach": 95, "rem": 95, "pct": 90, "status": 95, "note": 210}
        for c in cols:
            self.tree.heading(c, text=headers[c])
            self.tree.column(c, width=widths[c], anchor="center" if c in ("id", "date", "pct", "status") else "e")

        vsb = ttk.Scrollbar(tree_wrap, orient="vertical", command=self.tree.yview)
        self.tree.configure(yscrollcommand=vsb.set)
        self.tree.pack(side="left", fill="both", expand=True)
        vsb.pack(side="right", fill="y")
        self.tree.bind("<<TreeviewSelect>>", self.on_select_row)

        # Inline Editor Panel below table
        edit_box = tk.LabelFrame(self.tab_pay, text="تعديل الصف المحدد", bg=CARD_BG, font=("Segoe UI", 9, "bold"), padx=10, pady=8)
        edit_box.pack(fill="x", padx=10, pady=(0, 10))

        self.ed_branch = ttk.Combobox(edit_box, values=["ترانس", "الحضارة", "الدبلان", "الغوطة"], state="readonly", width=10)
        self.ed_date = tk.Entry(edit_box, width=12, justify="center")
        self.ed_desc = tk.Entry(edit_box, width=22, justify="right")
        self.ed_req = tk.Entry(edit_box, width=10, justify="center")
        self.ed_ach = tk.Entry(edit_box, width=10, justify="center")
        self.ed_status = ttk.Combobox(edit_box, values=["لم يبدأ", "قيد التحقيق", "تم التسديد", "لا يوجد استحقاق"], state="readonly", width=12)
        self.ed_note = tk.Entry(edit_box, width=24, justify="right")

        fields = [
            ("الفرع:", self.ed_branch),
            ("التاريخ:", self.ed_date),
            ("البيان:", self.ed_desc),
            ("المطلوب:", self.ed_req),
            ("المحقق:", self.ed_ach),
            ("الحالة:", self.ed_status),
            ("ملاحظات:", self.ed_note),
        ]
        for lbl, widget in reversed(fields):
            widget.pack(side="right", padx=(2, 8))
            tk.Label(edit_box, text=lbl, bg=CARD_BG, font=("Segoe UI", 9)).pack(side="right")

        tk.Button(edit_box, text="حفظ التعديل", bg=NAVY, fg="white", font=("Segoe UI", 9, "bold"),
                  relief="flat", padx=12, pady=4, cursor="hand2", command=self.save_edited_row).pack(side="left", padx=4)

    def _build_monthly_tab(self):
        cols = ("status", "pct", "rem", "ach", "req", "branches", "month")
        self.m_tree = ttk.Treeview(self.tab_month, columns=cols, show="headings", height=12)
        m_headers = {
            "month": "الشهر",
            "branches": "الأفرع المستحقة",
            "req": "المطلوب ($)",
            "ach": "المحقق ($)",
            "rem": "المتبقي ($)",
            "pct": "نسبة المحقق %",
            "status": "الحالة",
        }
        m_widths = {"month": 110, "branches": 240, "req": 110, "ach": 110, "rem": 110, "pct": 110, "status": 110}
        for c in cols:
            self.m_tree.heading(c, text=m_headers[c])
            self.m_tree.column(c, width=m_widths[c], anchor="center")
        self.m_tree.pack(fill="x", padx=10, pady=8)

        self.chart_canvas = tk.Canvas(self.tab_month, bg="white", height=230, highlightthickness=1, highlightbackground="#CBD5E1")
        self.chart_canvas.pack(fill="both", expand=True, padx=10, pady=(0, 10))
        self.chart_canvas.bind("<Configure>", lambda e: self.draw_chart())

    def refresh_all(self):
        self.save_data()
        tot_req = sum(float(p["required"] or 0) for p in self.payments)
        tot_ach = sum(float(p["achieved"] or 0) for p in self.payments)
        tot_rem = tot_req - tot_ach
        self.kpi_labels["req"].config(text=fmt_money(tot_req))
        self.kpi_labels["ach"].config(text=fmt_money(tot_ach))
        self.kpi_labels["rem"].config(text=fmt_money(tot_rem))
        self.kpi_labels["pct"].config(text=fmt_pct(tot_ach, tot_req))

        self.refresh_payments_tree()
        self.refresh_monthly()
        self.refresh_branches()

    def refresh_payments_tree(self):
        for item in self.tree.get_children():
            self.tree.delete(item)
        fb = self.filter_branch.get()
        fm = self.filter_month.get()
        for p in self.payments:
            if fb != "الكل" and p["branch"] != fb:
                continue
            if fm != "الكل" and str(month_from_date(p["date"])) != fm:
                continue
            req = float(p["required"] or 0)
            ach = float(p["achieved"] or 0)
            rem = req - ach
            self.tree.insert("", "end", iid=str(p["id"]), values=(
                p["note"], p["status"], fmt_pct(ach, req), fmt_money(rem),
                fmt_money(ach), fmt_money(req), p["desc"], p["date"], p["branch"], p["id"]
            ))

    def refresh_monthly(self):
        for item in self.m_tree.get_children():
            self.m_tree.delete(item)
        self.monthly_req = [0.0] * 12
        self.monthly_ach = [0.0] * 12
        branches = [set() for _ in range(12)]
        for p in self.payments:
            m = month_from_date(p["date"])
            if 1 <= m <= 12:
                self.monthly_req[m - 1] += float(p["required"] or 0)
                self.monthly_ach[m - 1] += float(p["achieved"] or 0)
                branches[m - 1].add(p["branch"])

        for i in range(12):
            req = self.monthly_req[i]
            ach = self.monthly_ach[i]
            rem = req - ach
            st = "لا يوجد استحقاق"
            if req > 0:
                st = "تم التسديد" if ach >= req else ("قيد التحقيق" if ach > 0 else "لم يبدأ")
            br_txt = " + ".join(sorted(branches[i])) if branches[i] else "—"
            self.m_tree.insert("", "end", values=(
                st, fmt_pct(ach, req), fmt_money(rem), fmt_money(ach), fmt_money(req), br_txt, MONTH_NAMES[i]
            ))
        self.draw_chart()

    def draw_chart(self):
        c = self.chart_canvas
        c.delete("all")
        w = c.winfo_width()
        h = c.winfo_height()
        if w < 100 or h < 80:
            return
        max_val = max(max(self.monthly_req), max(self.monthly_ach), 1000)
        pad_l, pad_r, pad_t, pad_b = 55, 25, 25, 35
        plot_w = w - pad_l - pad_r
        plot_h = h - pad_t - pad_b
        group_w = plot_w / 12
        bar_w = max(6, min(18, group_w * 0.32))

        c.create_line(pad_l, pad_t + plot_h, w - pad_r, pad_t + plot_h, fill="#94A3B8")
        c.create_text(w // 2, 12, text="المطلوب (أزرق) مقابل المحقق (أخضر) شهرياً", font=("Segoe UI", 10, "bold"), fill=NAVY)

        for i in range(12):
            cx = pad_l + (i + 0.5) * group_w
            h_req = (self.monthly_req[i] / max_val) * plot_h
            h_ach = (self.monthly_ach[i] / max_val) * plot_h
            y0 = pad_t + plot_h
            c.create_rectangle(cx - bar_w - 1, y0 - h_req, cx - 1, y0, fill=NAVY, outline="")
            c.create_rectangle(cx + 1, y0 - h_ach, cx + bar_w + 1, y0, fill=GREEN, outline="")
            c.create_text(cx, y0 + 14, text=f"ش{i+1}", font=("Segoe UI", 8), fill="#475569")

    def refresh_branches(self):
        for w in self.tab_branch.winfo_children():
            w.destroy()
        grid = tk.Frame(self.tab_branch, bg=BG_LIGHT, padx=12, pady=12)
        grid.pack(fill="both", expand=True)
        for col in range(2):
            grid.columnconfigure(col, weight=1, uniform="br")

        for idx, (b_name, (freq, ren, details)) in enumerate(BRANCH_META.items()):
            rows = [p for p in self.payments if p["branch"] == b_name]
            req = sum(float(p["required"] or 0) for p in rows)
            ach = sum(float(p["achieved"] or 0) for p in rows)
            rem = req - ach

            card = tk.Frame(grid, bg=CARD_BG, bd=1, relief="solid", padx=16, pady=14)
            card.grid(row=idx // 2, column=idx % 2, sticky="nsew", padx=8, pady=8)
            tk.Label(card, text=f"فرع {b_name}  ({freq})", bg=CARD_BG, fg=NAVY, font=("Segoe UI", 13, "bold"), anchor="e").pack(fill="x")
            tk.Label(card, text=details, bg=CARD_BG, fg="#64748B", font=("Segoe UI", 9), anchor="e").pack(fill="x", pady=(2, 8))
            tk.Label(card, text=f"المطلوب: {fmt_money(req)}   |   المحقق: {fmt_money(ach)}   |   المتبقي: {fmt_money(rem)}   |   نسبة التحقيق: {fmt_pct(ach, req)}",
                     bg="#F8FAFC", fg="#1E293B", font=("Segoe UI", 10, "bold"), pady=8, padx=8).pack(fill="x")
            tk.Label(card, text=f"تاريخ التجديد القادم: {ren}", bg=CARD_BG, fg="#475569", font=("Segoe UI", 9), anchor="e").pack(fill="x", pady=(6, 0))

    def on_select_row(self, _event):
        sel = self.tree.selection()
        if not sel:
            return
        self.selected_id = int(sel[0])
        row = next((p for p in self.payments if p["id"] == self.selected_id), None)
        if not row:
            return
        self.ed_branch.set(row["branch"])
        self.ed_date.delete(0, tk.END); self.ed_date.insert(0, row["date"])
        self.ed_desc.delete(0, tk.END); self.ed_desc.insert(0, row["desc"])
        self.ed_req.delete(0, tk.END); self.ed_req.insert(0, str(row["required"]))
        self.ed_ach.delete(0, tk.END); self.ed_ach.insert(0, str(row["achieved"]))
        self.ed_status.set(row["status"])
        self.ed_note.delete(0, tk.END); self.ed_note.insert(0, row["note"])

    def save_edited_row(self):
        if self.selected_id is None:
            messagebox.showinfo("تنبيه", "اختر صفاً من الجدول أولاً للتعديل.")
            return
        row = next((p for p in self.payments if p["id"] == self.selected_id), None)
        if not row:
            return
        try:
            req = max(0.0, float(self.ed_req.get() or 0))
            ach = max(0.0, float(self.ed_ach.get() or 0))
        except ValueError:
            messagebox.showerror("خطأ", "يرجى إدخال أرقام صحيحة للمطلوب والمحقق.")
            return
        row["branch"] = self.ed_branch.get()
        row["date"] = self.ed_date.get().strip()
        row["desc"] = self.ed_desc.get().strip()
        row["required"] = req
        row["achieved"] = ach
        row["status"] = self.ed_status.get()
        row["note"] = self.ed_note.get().strip()
        if req > 0 and ach >= req:
            row["status"] = "تم التسديد"
        elif ach > 0 and row["status"] == "لم يبدأ":
            row["status"] = "قيد التحقيق"
        self.refresh_all()

    def mark_selected_paid(self):
        if self.selected_id is None:
            messagebox.showinfo("تنبيه", "اختر صفاً من الجدول أولاً.")
            return
        row = next((p for p in self.payments if p["id"] == self.selected_id), None)
        if row:
            row["achieved"] = row["required"]
            row["status"] = "تم التسديد"
            self.refresh_all()

    def add_row(self):
        next_id = max((p["id"] for p in self.payments), default=0) + 1
        self.payments.append({
            "id": next_id, "branch": "الغوطة", "date": "2027-03-01",
            "desc": "دفعة جديدة", "required": 0, "achieved": 0, "status": "لم يبدأ", "note": ""
        })
        self.refresh_all()

    def delete_selected(self):
        if self.selected_id is None:
            return
        self.payments = [p for p in self.payments if p["id"] != self.selected_id]
        self.selected_id = None
        self.refresh_all()

    def export_csv(self):
        out_csv = os.path.join(os.path.dirname(DATA_FILE), "perfume_rents_2027_export.csv")
        with open(out_csv, "w", newline="", encoding="utf-8-sig") as f:
            writer = csv.writer(f)
            writer.writerow(["الفرع", "التاريخ", "البيان", "المطلوب ($)", "المحقق ($)", "المتبقي ($)", "نسبة التحقيق", "الحالة", "ملاحظات"])
            for p in self.payments:
                req = float(p["required"] or 0)
                ach = float(p["achieved"] or 0)
                writer.writerow([p["branch"], p["date"], p["desc"], req, ach, req - ach, fmt_pct(ach, req), p["status"], p["note"]])
        messagebox.showinfo("تم التصدير", f"تم تصدير الملف بنجاح إلى:\n{out_csv}")

    def reset_data(self):
        if messagebox.askyesno("تأكيد", "هل تريد استعادة البيانات الافتراضية لعام 2027؟"):
            self.payments = [dict(row) for row in DEFAULT_PAYMENTS]
            self.selected_id = None
            self.refresh_all()


if __name__ == "__main__":
    app = RentManagerApp()
    app.mainloop()
