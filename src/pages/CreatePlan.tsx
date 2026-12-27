import { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { db } from "../db/database";
import { savePlan, pauseActivePlans } from "../db/dbSync";
import { JUZ_PAGES, JUZ_NAMES, FAMI_BI_SHAWQ_DAYS, getSevenCastlesPortionsTable } from "../utils/planGenerator";
import { DailyAmount, QuranPlan, PlanType, FlexibleDayConfig } from "../types";
import {
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Save,
  Calendar as CalendarIcon,
  Info,
  Book,
  FileText,
  Repeat,
  Layers,
  Search,
  Check,
  BookOpen,
  Heart,
  Download,
  Plus,
  Trash2,
  Sparkles,
  Globe,
  Star,
  Shield,
  Award,
  Sliders,
  CheckCircle2,
  Clock,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { SURAH_METADATAList, getPageForVerse, getPagesForVerseRange } from "../utils/quranPageMapping";
import { computeOldMemCoverage, removeJuzFromVerseRanges, formatSurahIntervalsShort } from "../utils/oldMemSync";
import { GLOBAL_MEMORIZATION_PRESETS, GlobalMemorizationPresetInfo } from "../data/globalMemorizationPresets";
import { GlobalPresetMemorizationSection } from "../components/plan/GlobalPresetMemorizationSection";

export interface PresetPlanInfo {
  id: string;
  category: "world_traditions" | "khatmah" | "deep_fixation";
  title: string;
  badge: string;
  shortDesc: string;
  fullDesc: string;
  dailyPace: string;
  repetitionText: string;
  cycleText: string;
  color: "emerald" | "blue" | "amber" | "teal" | "indigo" | "purple" | "rose";
  tag: string;
}

export const PRESET_PLANS: PresetPlanInfo[] = [
  // 1. المناهج والطرائق العالمية المعتمدة في العالم الإسلامي
  {
    id: "fami_bi_shawq",
    category: "world_traditions",
    title: "خطة «فَمِي بِشَوْقٍ» المأثورة",
    badge: "ختم كل 7 أيام (سُنّة الصحابة)",
    shortDesc: "تحزيب الصحابة المأثور (3، 5، 7، 9، 11، 13، والمفصل) لختم القرآن أسبوعياً.",
    fullDesc: "خطة مأثورة عن الصحابة رضوان الله عليهم: يقسم القرآن إلى ٧ أقسام تبدأ بحروف (ف، م، ي، ب، ش، و، ق). يُقرأ كل قسيم مرة واحدة يومياً لختم القرآن كاملاً كل أسبوع في دورة مستمرة بدون تكرار يومي.",
    dailyPace: "قسيم واحد (حوالي 85 صفحة) يومياً",
    repetitionText: "قراءة سردية مرة واحدة لكل قسيم بدون تكرار",
    cycleText: "٧ أيام تتجدد دورياً (ختمة كل أسبوع)",
    color: "emerald",
    tag: "مأثورة عن الصحابة رضوان الله عليهم",
  },
  {
    id: "shinqiti_fiftieth",
    category: "world_traditions",
    title: "طريقة الشناقطة (الطريقة الخمسينية المباركة)",
    badge: "50 تكراراً دبر الصلوات الخمس",
    shortDesc: "المنهج الشنقيطي الموريتاني الراسخ: تكرار صفحة واحدة 10 مرات دبر كل صلاة مكتوبة لتثبيتها كالفاتحة.",
    fullDesc: "المنهج الشنقيطي التاريخي المشهور في موريتانيا وغرب إفريقيا لإتقان الحفظ: يعتمد على تخصيص صفحة واحدة وتكرارها ١٠ مرات دبر كل صلاة من الصلوات الخمس المكتوبة (١٠ بعد الفجر، ١٠ بعد الظهر، ١٠ بعد العصر، ١٠ بعد المغرب، ١٠ بعد العشاء = ٥٠ تكراراً يومياً)، مع جلسة تسميع غيباً قبل النوم وعند الاستيقاظ. يثمر حفظاً راسخاً لا يتزعزع.",
    dailyPace: "صفحة واحدة يومياً (مكررة ٥٠ مرة)",
    repetitionText: "٥٠ تكراراً (١٠ مرات دبر كل صلاة مكتوبة)",
    cycleText: "تثبيت تراكمي يومي راسخ كالفاتحة",
    color: "amber",
    tag: "تراث المحاظر الموريتانية الشهيرة",
  },
  {
    id: "moroccan_hizb_ratib",
    category: "world_traditions",
    title: "منهج الحزب الراتب المغربي (راتب الصباح والمساء)",
    badge: "حزبان / يوم (ختمة شهرية مستمرة)",
    shortDesc: "السنة المغربية الأندلسية العريقة المستمرة منذ القرن السادس الهجري: حزب بعد الفجر وحزب بعد المغرب.",
    fullDesc: "المنهج التقليدي الراسخ في مساجد وزوايا المغرب والجزائر والأندلس منذ عهد الموحدين: قراءة حزب كامل (نصف جزء - ١٠ صفحات) دبر صلاة الصبح (راتب الصباح)، وحزب كامل دبر صلاة المغرب (راتب المساء). يختم الحافظ القرآن كاملاً كل شهر بسلاسة وبركة وهدوء دون انقطاع طوال حياته.",
    dailyPace: "حزبان (جزء كامل = ٢٠ صفحة) يومياً",
    repetitionText: "قراءة راتبة مرتين يومياً (صباحاً ومساءً)",
    cycleText: "٣٠ يوماً لكل ختمة (ختمة شهرية مستمرة مدى الحياة)",
    color: "emerald",
    tag: "التقليد المغربي الأندلسي العريق",
  },
  {
    id: "ottoman_system",
    category: "world_traditions",
    title: "الطريقة التركية العثمانية (نظام القوس والتراكم)",
    badge: "سرد 50 صفحة / يوم (ختم كل 12 يوماً)",
    shortDesc: "منهج الحلقات القرآنية العثمانية في تركيا والبلقان: مراجعة القرآن بحزم متقاطعة تربط أطراف المصحف.",
    fullDesc: "المنهج التاريخي المعمول به في المدارس القرآنية بتركيا وإسطنبول والبلقان: يقوم على تقسيم المصحف إلى مسارات أفقية متقاطعة تربط أوائل وأواخر الأجزاء ومواقع المتشابهات. مراجعة جزأين ونصف (٥٠ صفحة) يومياً لسرد المصحف كاملاً كل ١٢ يوماً (ختمتان ونصف شهرياً)، ليصبح الحافظ مستحضراً لأماكن الصفحات وتسلسلها كشريط مرئي.",
    dailyPace: "جزأين ونصف (٥٠ صفحة) يومياً",
    repetitionText: "سرد متقن مع تدقيق المتشابهات وأطراف الصفحات",
    cycleText: "١٢ يوماً لكل ختمة كاملة (ختمتان ونصف/شهر)",
    color: "teal",
    tag: "المدارس العثمانية الكلاسيكية",
  },
  {
    id: "king_fahd_majlis",
    category: "world_traditions",
    title: "طريقة مجمع الملك فهد والجمعيات (القريب والبعيد)",
    badge: "حزب قريب مكرر 3x + جزأين بعيد",
    shortDesc: "المنهج المعتمد في جمعيات تحفيظ القرآن بالمملكة ومراكز الإقراء: مسار مراجعة القريب مع مسار سرد البعيد.",
    fullDesc: "المنهج النموذجي الأكثر نجاحاً في حلقات تحفيظ القرآن بالمملكة ومجمع الملك فهد: يجمع بين مسارين يوميين متوازيين: مسار مراجعة القريب (حزب واحد مكرر ٣ مرات لتمكين الحفظ الحديث وربطه)، ومسار مراجعة البعيد (سرد جزأين كاملين يومياً من الحفظ القديم لربط أجزاء المصحف وختمه كل ١٥ يوماً).",
    dailyPace: "جزأين سرد عام + حزب واحد تثبيت مكثف",
    repetitionText: "سرد 1x للمحفوظ البعيد + تكرار 3x للقريب",
    cycleText: "ختمة دورية كل ١٥ يوماً مع تثبيت مستمر",
    color: "blue",
    tag: "منهج الحلقات النموذجية المعتمد",
  },

  // 2. خطط الختم والمراجعة الدورية
  {
    id: "khatm_6_days",
    category: "khatmah",
    title: "خطة كبار الحفاظ (ختم كل 6 أيام)",
    badge: "5 أجزاء / يوم (ختم في 6 أيام)",
    shortDesc: "خطة أصحاب الهمم العالية وطلاب الإجازة: 5 أجزاء يومياً لختم المصحف 5 مرات شهرياً.",
    fullDesc: "خطة كبار المتقنين والمجازين بالأسانيد القرآنية: مراجعة ٥ أجزاء (١٠٠ صفحة) يومياً لختم القرآن كاملاً كل ٦ أيام (٥ ختمات كل شهر)، ليصبح القرآن غضاً طرياً جارياً على اللسان كالفاتحة.",
    dailyPace: "٥ أجزاء (١٠٠ صفحة) يومياً",
    repetitionText: "سرد متقن مرة واحدة يومياً",
    cycleText: "٦ أيام لكل ختمة كاملة (5 ختمات/شهر)",
    color: "amber",
    tag: "همم عالية وإتقان فائق للمجازين",
  },
  {
    id: "khatm_10_days",
    category: "khatmah",
    title: "خطة ختم كل 10 أيام (3 أجزاء يومياً)",
    badge: "3 أجزاء / يوم (ختم في 10 أيام)",
    shortDesc: "الخطة الذهبية للحفاظ: قراءة 3 أجزاء يومياً لختم القرآن 3 مرات كل شهر.",
    fullDesc: "الخطة الأكثر شهرة واعتماداً عند جمهور الحفاظ وكبار مشايخ الإقراء. مراجعة 3 أجزاء (60 صفحة) يومياً بسرد متقن، تمكّن الحافظ من إتمام 3 ختمات كاملة شهرياً مع رسوخ فائق للمتشابهات.",
    dailyPace: "٣ أجزاء (٦٠ صفحة) يومياً",
    repetitionText: "سرد متقن مرة واحدة يومياً",
    cycleText: "١٠ أيام تتجدد دورياً (3 ختمات/شهر)",
    color: "blue",
    tag: "الخطة الذهبية لجمهور الحفاظ",
  },
  {
    id: "khatm_14_days",
    category: "khatmah",
    title: "خطة الختمة نصف الشهرية الدقيقة (كل 14 يوماً)",
    badge: "43 صفحة / يوم (ختم كل أسبوعين)",
    shortDesc: "ختم القرآن مرتين شهرياً بالضبط بمعدل 43 صفحة (جزأين وحزب) كل يوم.",
    fullDesc: "خطة ميزانية دقيقة للمتقنين: قراءة ٤٣ صفحة (جزأين وحزب كامل) كل يوم لإنهاء الختمة كل أسبوعين بالتحديد (ختمتان كاملتان كل ٢٨ يوماً). تمتاز بانتظامها الزمني الدقيق مع أسابيع الشهر.",
    dailyPace: "٤٣ صفحة (جزأين وحزب) يومياً",
    repetitionText: "سرد متقن مرة واحدة يومياً",
    cycleText: "١٤ يوماً لكل ختمة (ختمة كل أسبوعين)",
    color: "purple",
    tag: "دورة منتظمة كل أسبوعين",
  },
  {
    id: "khatm_15_days",
    category: "khatmah",
    title: "خطة الختمة النصف شهرية (جزأين يومياً)",
    badge: "جزأين / يوم (ختم في 15 يوماً)",
    shortDesc: "خطة متوازنة ومستدامة: قراءة جزأين كل يوم لختم المصحف مرتين شهرياً.",
    fullDesc: "خطة متوازنة وواقعية جداً تناسب الموظفين والطلاب والشاغلين: مراجعة جزأين (٤٠ صفحة) يومياً دون إجهاد، تضمن إتمام ختمتين متقنتين كل شهر والحفاظ على العهد القرآني مستمراً.",
    dailyPace: "جزأين (٤٠ صفحة) يومياً",
    repetitionText: "قراءة سردية مرة واحدة يومياً",
    cycleText: "١٥ يوماً لكل ختمة (ختمتان/شهر)",
    color: "teal",
    tag: "وتيرة متوازنة ومستدامة",
  },
  {
    id: "khatm_30_days",
    category: "khatmah",
    title: "خطة الختمة الشهرية المستمرة (جزء يومياً)",
    badge: "جزء واحد / يوم (ختم كل 30 يوماً)",
    shortDesc: "الورد الأساسي الدائم: جزء كامل كل يوم لختم القرآن شهرياً مدار العام.",
    fullDesc: "الورد الأساسي اليومي الذي لا ينبغي لحافظ تركه: قراءة جزء كامل (٢٠ صفحة) كل يوم لختم القرآن مرة كل شهر، وهي وتيرة مباركة تمنع تفلت القرآن وتضمن استمرار الاتصال بكتاب الله.",
    dailyPace: "جزء واحد (٢٠ صفحة) يومياً",
    repetitionText: "قراءة متأنية مرة واحدة يومياً",
    cycleText: "٣٠ يوماً لكل ختمة (ختمة شهرية)",
    color: "indigo",
    tag: "الورد اليومي الدائم",
  },
  {
    id: "khatm_40_days",
    category: "khatmah",
    title: "خطة الختمة الهادئة المتأنية (كل 40 يوماً)",
    badge: "15 صفحة / يوم (ختم كل 40 يوماً)",
    shortDesc: "الخطة الموصى بها للموظفين والشاغلين: 15 صفحة (3 أرباع الحزب) يومياً بتؤدة وترتيل.",
    fullDesc: "خطة مأثورة مستوحاة من هدي النبي ﷺ وأصحابه بختم القرآن في أربعين يوماً لمن انشغل بأعباء الحياة والعمل: مراجعة ١٥ صفحة (ثلاثة أرباع الحزب) يومياً بقراءة متأنية وتدبر، تضمن إتمام أكثر من ٩ ختمات سنوياً دون مشقة أو انقطاع، وهي أفضل خطة للاستدامة مدى الحياة.",
    dailyPace: "١٥ صفحة (٣ أرباع الحزب) يومياً",
    repetitionText: "قراءة متأنية مع تدبر مرة واحدة يومياً",
    cycleText: "٤٠ يوماً لكل ختمة (9 ختمات مباركة سنوياً)",
    color: "indigo",
    tag: "استدامة وهدوء لأصحاب الأعمال",
  },

  // 3. خطط التثبيت العميق والإتقان
  {
    id: "deep_hizb_5x",
    category: "deep_fixation",
    title: "خطة الحصون الخمسة للتثبيت العميق",
    badge: "حزب مكرر 5 مرات (تثبيت مهتز)",
    shortDesc: "منهج علاج الحفظ المهتز والنسيان: تكرار الحزب 5 مرات لترسيخه كالفاتحة.",
    fullDesc: "المنهج المعتمد لدى كبار مشايخ الإتقان ومراكز الإقراء لعلاج الحفظ المهتز والمتردد: مراجعة حزب واحد (١٠ صفحات) يومياً مع تكراره ٥ مرات في جلسات متفرقة (أو بعد الصلوات) حتى يثبت ثبات الجبال.",
    dailyPace: "حزب واحد (١٠ صفحات) مكرر ٥ مرات",
    repetitionText: "٥ تكرارات مركزة للورد اليومي",
    cycleText: "٦٠ يوماً لتثبيت المصحف كاملاً",
    color: "purple",
    tag: "علاج الحفظ المهتز والتردد",
  },
  {
    id: "deep_two_quarters_4x",
    category: "deep_fixation",
    title: "خطة تثبيت الربعين المكثفة",
    badge: "ربعان مكرران 4 مرات",
    shortDesc: "تثبيت دقيق وفائق التركيز للحفظ الحديث والأرباع الصعبة والمتشابهة.",
    fullDesc: "تثبيت ميكروسكوبي مركز: قراءة ربعين (نصف حزب - حوالي ٥ صفحات) وتكرارها ٤ مرات يومياً. مثالية لتمكين الحفظ الجديد وضبط مواضع المتشابهات والتفلت قبل الانتقال لما بعدها.",
    dailyPace: "ربعان (نصف حزب) مكررة ٤ مرات",
    repetitionText: "٤ تكرارات يومية متقنة",
    cycleText: "١٢٠ يوماً للتثبيت الشامل الراسخ",
    color: "rose",
    tag: "تركيز فائق وضبط المتشابهات",
  },
  {
    id: "dual_review_fixation",
    category: "deep_fixation",
    title: "خطة التثبيت التراكمي المزدوج",
    badge: "مسار مزدوج (مراجعة + تثبيت)",
    shortDesc: "الجمع بين مسار مراجعة عامة (3 أجزاء) ومسار تثبيت عميق لنصف جزء مكرر 5 مرات.",
    fullDesc: "طريقة ذكية ومعتمدة عند الحفاظ المهرة: الجمع بين مسار مراجعة سريعة لربط القرآن كاملاً كل ١٠ أيام (٣ أجزاء يومياً)، ومسار تثبيت متوازٍ لنصف جزء مكرر ٥ مرات يومياً لحفر الآيات في الذاكرة العميقة.",
    dailyPace: "٣ أجزاء مراجعة + نصف جزء تثبيت مكرر",
    repetitionText: "سرد 1x للمراجعة + 5x للتثبيت",
    cycleText: "مراجعة دورية كل 10 أيام وتثبيت مستمر",
    color: "emerald",
    tag: "مساران متوازيان ذكيان",
  },
  {
    id: "mufassal_fixation",
    category: "deep_fixation",
    title: "خطة تثبيت حزب المفصل (من ق إلى الناس)",
    badge: "الأجزاء 28 و 29 و 30 (65 سورة)",
    shortDesc: "إتقان قصار السور والأجزاء الثلاثة الأخيرة الأكثر قراءة في الصلوات والمحاريب.",
    fullDesc: "البدء بالأولى والأكثر استخداماً: تثبيت الأجزاء الثلاثة الأخيرة (المفصل: من سورة ق إلى سورة الناس - ٦٥ سورة) بمعدل نصف جزء يومياً مكرر ٣ مرات، لتكون حاضرة غضة في الصلاة والقيام.",
    dailyPace: "نصف جزء (١٠ صفحات) مكرر ٣ مرات",
    repetitionText: "٣ تكرارات يومياً",
    cycleText: "٦ أيام لكل دورة تثبيت (تتكرر دورياً)",
    color: "amber",
    tag: "لأئمة المساجد والمصلين والمحاريب",
  },
];

export default function CreatePlan() {
  const navigate = useNavigate();
  const { id } = useParams<{ id?: string }>();
  const isEditMode = !!id;

  const isFirstRenderAfterLoad = useRef(true);

  const getFixationLabel = (type: string) => {
    switch (type) {
      case "juz":
        return "الجزء";
      case "hizb":
        return "الحزب";
      case "half_hizb":
        return "نصف الحزب";
      case "quarter_hizb":
        return "ربع الحزب";
      case "two_pages":
        return "الصفحتين";
      case "page":
        return "الصفحة";
      case "custom_pages":
        return fixationCustomPages === 1
          ? "الصفحة"
          : fixationCustomPages === 2
            ? "الصفحتين"
            : `${fixationCustomPages} صفحات`;
      default:
        return "المقدار";
    }
  };

  const [mainPlanType, setMainPlanType] = useState<PlanType>("memorization");
  const [planName, setPlanName] = useState<string>("");

  // Memorization State
  const [planType, setPlanType] = useState<
    "juz" | "seven_castles" | "flexible" | "global_preset"
  >("seven_castles");
  const [selectedGlobalPresetId, setSelectedGlobalPresetId] = useState<string>("al_husun_al_khamsah");
  const [globalPresetCategory, setGlobalPresetCategory] = useState<string>("all");
  const [globalPresetStartMode, setGlobalPresetStartMode] = useState<"from_beginning" | "descending_juz30" | "custom_pages">("from_beginning");
  const [globalPresetDailyAmount, setGlobalPresetDailyAmount] = useState<DailyAmount>(DailyAmount.ONE_PAGE);
  const [globalPresetFixationReps, setGlobalPresetFixationReps] = useState<number>(40);
  const [globalPresetHasPriorMemorization, setGlobalPresetHasPriorMemorization] = useState<boolean>(false);
  const [flexibleDayConfigs, setFlexibleDayConfigs] = useState<
    Record<number, FlexibleDayConfig>
  >(() => {
    const defaults: Record<number, FlexibleDayConfig> = {};
    for (let i = 0; i <= 6; i++) {
      defaults[i] = {
        hasMemorization: true,
        hasFixation: true,
        hasReview: true,
        hasCumulativeReview: false,
        hasOldMemorizationReview: true,
      };
    }
    return defaults;
  });
  const [flexibleDurationMode, setFlexibleDurationMode] = useState<
    "unlimited" | "weeks" | "range"
  >("unlimited");
  const [flexibleDurationWeeks, setFlexibleDurationWeeks] = useState<number>(3);
  const [flexibleEndDate, setFlexibleEndDate] = useState<string>("");
  const [juz, setJuz] = useState<number>(1);
  const [selectedJuzsToMemorize, setSelectedJuzsToMemorize] = useState<
    number[]
  >([]);
  const [startPage, setStartPage] = useState<number>(1);
  const [endPage, setEndPage] = useState<number>(21);
  const [dailyAmount, setDailyAmount] = useState<DailyAmount>(
    DailyAmount.ONE_PAGE,
  );

  // Review State
  const [reviewJuzAmount, setReviewJuzAmount] = useState<number>(3);
  const [reviewAmountType, setReviewAmountType] = useState<"juz" | "pages" | "quarter_hizb">(
    "juz",
  );
  const [reviewQuarterHizbAmount, setReviewQuarterHizbAmount] = useState<number>(1);
  const [reviewPageAmount, setReviewPageAmount] = useState<number>(10);
  const [fixationAmountType, setFixationAmountType] = useState<string>("hizb");
  const [fixationCustomPages, setFixationCustomPages] = useState<number>(3);
  const [fixationRepetitions, setFixationRepetitions] = useState<number>(4);
  const [fixationRepetitionMode, setFixationRepetitionMode] = useState<
    "entire_portion" | "page_by_page"
  >("entire_portion");
  const [includeFixation, setIncludeFixation] = useState<boolean>(true);
  const [includeRecitation, setIncludeRecitation] = useState<boolean>(false);
  const [includeListening, setIncludeListening] = useState<boolean>(false);
  const [reviewTab, setReviewTab] = useState<"custom" | "presets">("custom");
  const [selectedPresetId, setSelectedPresetId] = useState<string>("fami_bi_shawq");
  const [presetCategory, setPresetCategory] = useState<
    "all" | "world_traditions" | "khatmah" | "deep_fixation"
  >("all");
  const [presetStartJuz, setPresetStartJuz] = useState<number>(1);
  const [presetRepetitions, setPresetRepetitions] = useState<number>(5);
  const [reviewPlanMode, setReviewPlanMode] = useState<"custom" | "fami_bi_shawq">("custom");
  const [famiStartDay, setFamiStartDay] = useState<number>(0);
  const [firstDayOfWeek, setFirstDayOfWeek] = useState<number>(0);
  const [showPlanSummary, setShowPlanSummary] = useState<boolean>(false);

  // Memorization independent repetitions state
  const [dailyFixationRepetitions, setDailyFixationRepetitions] =
    useState<number>(5);
  const [weeklyReviewRepetitions, setWeeklyReviewRepetitions] =
    useState<number>(3);
  const [cumulativeReviewRepetitions, setCumulativeReviewRepetitions] =
    useState<number>(2);

  const [startDate, setStartDate] = useState<string>(
    new Date().toISOString().split("T")[0],
  );

  // Old Memorization State
  const [hasOldMemorization, setHasOldMemorization] = useState<boolean>(false);
  const [oldMemType, setOldMemType] = useState<"range" | "juz" | "surah">("range");
  const [oldMemorizationRanges, setOldMemorizationRanges] = useState<
    { start: number; end: number }[]
  >([{ start: 1, end: 20 }]);
  const [selectedOldJuzs, setSelectedOldJuzs] = useState<number[]>([]);
  const [selectedOldSurahs, setSelectedOldSurahs] = useState<string[]>([]);
  const [oldMemVerseRanges, setOldMemVerseRanges] = useState<
    { surah: string; start: number; end: number }[]
  >([]);
  const [useExactStartAyah, setUseExactStartAyah] = useState<boolean>(false);
  const [startSurah, setStartSurah] = useState<string>("غافر");
  const [startAyah, setStartAyah] = useState<number>(1);
  const [surahSearch, setSurahSearch] = useState<string>("");

  const oldMemCoverage = useMemo(
    () =>
      computeOldMemCoverage(
        oldMemType,
        oldMemorizationRanges,
        selectedOldJuzs,
        selectedOldSurahs,
        oldMemVerseRanges,
        JUZ_PAGES,
      ),
    [oldMemType, oldMemorizationRanges, selectedOldJuzs, selectedOldSurahs, oldMemVerseRanges],
  );

  const handleOldMemTabChange = (nextTab: "range" | "juz" | "surah") => {
    if (nextTab === oldMemType) return;
    const cov = computeOldMemCoverage(
      oldMemType,
      oldMemorizationRanges,
      selectedOldJuzs,
      selectedOldSurahs,
      oldMemVerseRanges,
      JUZ_PAGES,
    );
    if (nextTab === "surah") {
      setSelectedOldSurahs(cov.fullSurahs);
      setOldMemVerseRanges(cov.partialVerseRanges);
    } else if (nextTab === "juz") {
      setSelectedOldJuzs(cov.fullJuzs);
      setOldMemVerseRanges(cov.remainderVerseRangesForJuz);
    } else {
      setOldMemorizationRanges(cov.fullPageRanges);
      setOldMemVerseRanges(cov.remainderVerseRangesForRange);
    }
    setOldMemType(nextTab);
  };

  const toggleOldJuz = (n: number) => {
    if (selectedOldJuzs.includes(n)) {
      setSelectedOldJuzs((prev) => prev.filter((x) => x !== n));
      return;
    }
    if (oldMemCoverage.juzStatus[n] === "partial") {
      setSelectedOldJuzs((prev) => [...prev, n].sort((a, b) => a - b));
      setOldMemVerseRanges((prev) => removeJuzFromVerseRanges(prev, n, JUZ_PAGES));
      return;
    }
    setSelectedOldJuzs((prev) => [...prev, n].sort((a, b) => a - b));
  };

  const toggleOldSurah = (name: string) => {
    if (selectedOldSurahs.includes(name)) {
      setSelectedOldSurahs((prev) => prev.filter((x) => x !== name));
      return;
    }
    if (oldMemCoverage.surahStatus[name] === "partial") {
      setSelectedOldSurahs((prev) => [...prev, name]);
      setOldMemVerseRanges((prev) => prev.filter((vr) => vr.surah !== name));
      return;
    }
    setSelectedOldSurahs((prev) => [...prev, name]);
  };

  const clearPartialOldSurah = (name: string) => {
    setOldMemVerseRanges((prev) => prev.filter((vr) => vr.surah !== name));
  };

  const updateRange = (
    index: number,
    field: "start" | "end",
    value: number,
  ) => {
    setOldMemorizationRanges((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const removeRange = (index: number) => {
    setOldMemorizationRanges((prev) => prev.filter((_, i) => i !== index));
  };

  const addRange = () => {
    const lastRange =
      oldMemorizationRanges[oldMemorizationRanges.length - 1];
    const nextStart = lastRange
      ? Math.min(604, Math.max(lastRange.start, lastRange.end) + 1)
      : 1;
    const nextEnd = Math.min(604, nextStart + 19);
    setOldMemorizationRanges((prev) => [
      ...prev,
      { start: nextStart, end: nextEnd },
    ]);
  };
  const [isSevenCastlesDescending, setIsSevenCastlesDescending] =
    useState<boolean>(false);
  const [sevenCastlesStartMode, setSevenCastlesStartMode] = useState<
    "juz" | "page"
  >("juz");
  const [flexibleStartMode, setFlexibleStartMode] = useState<
    "juz" | "page" | "surah"
  >("page");
  const [juzPlanStartMode, setJuzPlanStartMode] = useState<
    "juz" | "page" | "surah"
  >("juz");
  const [selectedJuzSurahs, setSelectedJuzSurahs] = useState<string[]>([]);
  const [juzSurahSearch, setJuzSurahSearch] = useState<string>("");
  const [oldMemReviewMode, setOldMemReviewMode] = useState<
    "auto" | "custom_days" | "custom_amount"
  >("auto");
  const [oldMemCustomDays, setOldMemCustomDays] = useState<number>(7);
  const [oldMemCustomAmountType, setOldMemCustomAmountType] = useState<
    "pages" | "quarter_hizb" | "juz"
  >("pages");
  const [oldMemCustomAmountValue, setOldMemCustomAmountValue] =
    useState<number>(10);

  // Info panels collapse/expand states
  const [showInfoDailyAmount, setShowInfoDailyAmount] = useState<boolean>(false);
  const [showReviewInfo, setShowReviewInfo] = useState<boolean>(false);

  // Adhkar State
  const [addAdhkar, setAddAdhkar] = useState<boolean>(false);
  const [adhkarList, setAdhkarList] = useState<
    { dhikr: string; count: number }[]
  >([{ dhikr: "", count: 1 }]);

  const getJuzForPage = (page: number): number => {
    for (let j = 1; j <= 30; j++) {
      const range = JUZ_PAGES[j];
      if (range && page >= range.start && page <= range.end) {
        return j;
      }
    }
    return 1;
  };

  // Specific Review State for consolidation plan
  const [isSpecificReview, setIsSpecificReview] = useState<boolean>(false);
  const [reviewRangeMode, setReviewRangeMode] = useState<
    "full" | "specific" | "custom_pages"
  >("full");
  const [reviewStartPage, setReviewStartPage] = useState<number>(1);
  const [reviewEndPage, setReviewEndPage] = useState<number>(604);
  const [specificReviewType, setSpecificReviewType] = useState<"juz" | "surah">(
    "juz",
  );
  const [selectedReviewJuzs, setSelectedReviewJuzs] = useState<number[]>([]);
  const [selectedReviewSurahs, setSelectedReviewSurahs] = useState<string[]>(
    [],
  );
  const [reviewSurahSearch, setReviewSurahSearch] = useState<string>("");
  const [reviewStartJuz, setReviewStartJuz] = useState<number>(1);
  const [reviewTracks, setReviewTracks] = useState<any[]>([]);

  const createNewReviewTrack = () => ({
    id: `track-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    reviewRangeMode: "full" as const,
    reviewStartPage: 1,
    reviewEndPage: 604,
    selectedReviewJuzs: [],
    selectedReviewSurahs: [],
    reviewAmountType: "juz" as const,
    reviewJuzAmount: 2,
    reviewPageAmount: 10,
    startJuz: 1,
    specificReviewType: "juz" as const,
    surahSearch: "",
  });

  const updateTrack = (id: string, updatedFields: Partial<any>) => {
    setReviewTracks(prev => prev.map(t => t.id === id ? { ...t, ...updatedFields } : t));
  };

  const removeTrack = (id: string) => {
    setReviewTracks(prev => prev.filter(t => t.id !== id));
  };

  const addTrack = () => {
    setReviewTracks(prev => [...prev, createNewReviewTrack()]);
  };

  // Specific Fixation State for consolidation plan (المراجعة العميقة والتثبيت)
  const [isSpecificFixation, setIsSpecificFixation] = useState<boolean>(false);
  const [fixationRangeMode, setFixationRangeMode] = useState<
    "full" | "specific" | "custom_pages"
  >("full");
  const [fixationStartPage, setFixationStartPage] = useState<number>(1);
  const [fixationEndPage, setFixationEndPage] = useState<number>(604);
  const [specificFixationType, setSpecificFixationType] = useState<
    "juz" | "surah"
  >("juz");
  const [selectedFixationJuzs, setSelectedFixationJuzs] = useState<number[]>(
    [],
  );
  const [selectedFixationSurahs, setSelectedFixationSurahs] = useState<
    string[]
  >([]);
  const [fixationSurahSearch, setFixationSurahSearch] = useState<string>("");
  const [fixationStartJuz, setFixationStartJuz] = useState<number>(1);

  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Load existing plan if in edit mode
  useEffect(() => {
    if (isEditMode && id) {
      db.plans.get(Number(id)).then((plan) => {
        if (plan) {
          if (plan.name) {
            setPlanName(plan.name);
          }
          if (plan.planType) {
            setMainPlanType(plan.planType);
          }
          if (plan.isFlexible) {
            setPlanType("flexible");
            if (plan.flexibleDayConfigs) {
              const defaults: Record<number, FlexibleDayConfig> = {};
              for (let i = 0; i <= 6; i++) {
                defaults[i] = {
                  hasMemorization: true,
                  hasFixation: true,
                  hasReview: true,
                  hasCumulativeReview: false,
                  hasOldMemorizationReview: true,
                };
              }
              setFlexibleDayConfigs({
                ...defaults,
                ...plan.flexibleDayConfigs,
              });
            }
            if (plan.selectedJuzsToMemorize) {
              setSelectedJuzsToMemorize(plan.selectedJuzsToMemorize);
              if (plan.selectedJuzsToMemorize.length > 0) {
                setJuz(plan.selectedJuzsToMemorize[0]);
              }
            } else if (plan.juzNumber !== undefined) {
              setSelectedJuzsToMemorize([plan.juzNumber]);
              setJuz(plan.juzNumber);
            }
            if (plan.flexibleDurationMode) {
              setFlexibleDurationMode(plan.flexibleDurationMode);
            }
            if (plan.flexibleDurationWeeks !== undefined) {
              setFlexibleDurationWeeks(plan.flexibleDurationWeeks);
            }
            if (plan.flexibleEndDate) {
              setFlexibleEndDate(
                new Date(plan.flexibleEndDate).toISOString().split("T")[0],
              );
            }
            if (plan.flexibleStartMode) {
              setFlexibleStartMode(
                plan.flexibleStartMode as "juz" | "page" | "surah",
              );
            } else if (
              plan.selectedJuzsToMemorize &&
              plan.selectedJuzsToMemorize.length > 0
            ) {
              // Fallback for older plans: if juzs were selected, it was probably 'juz' mode
              setFlexibleStartMode("juz");
            }
          } else if (plan.isSevenCastles) {
            setPlanType("seven_castles");
            setJuz(plan.juzNumber || 1);
            if (plan.sevenCastlesStartMode) {
              setSevenCastlesStartMode(plan.sevenCastlesStartMode);
            }
          } else if (plan.juzNumber !== undefined) {
            setPlanType("juz");
            setJuz(plan.juzNumber);
            if (plan.juzPlanStartMode) {
              setJuzPlanStartMode(plan.juzPlanStartMode);
            } else if (
              plan.selectedJuzsToMemorize &&
              plan.selectedJuzsToMemorize.length > 0
            ) {
              setJuzPlanStartMode("juz");
            } else if (
              plan.selectedJuzSurahs &&
              plan.selectedJuzSurahs.length > 0
            ) {
              setJuzPlanStartMode("surah");
            } else {
              setJuzPlanStartMode("page");
            }
            if (plan.selectedJuzSurahs) {
              setSelectedJuzSurahs(plan.selectedJuzSurahs);
            }
            if (plan.selectedJuzsToMemorize) {
              setSelectedJuzsToMemorize(plan.selectedJuzsToMemorize);
            } else {
              setSelectedJuzsToMemorize([plan.juzNumber]);
            }
          } else {
            setPlanType("juz");
            setJuzPlanStartMode("page");
          }
          setStartPage(plan.startPage);
          setEndPage(plan.endPage);
          setDailyAmount(plan.dailyAmount);
          if (plan.reviewJuzAmount !== undefined) {
            setReviewJuzAmount(plan.reviewJuzAmount);
          }
          if (plan.reviewAmountType !== undefined) {
            setReviewAmountType(plan.reviewAmountType);
          }
          if (plan.reviewQuarterHizbAmount !== undefined) {
            setReviewQuarterHizbAmount(plan.reviewQuarterHizbAmount);
          }
          if (plan.reviewPageAmount !== undefined) {
            setReviewPageAmount(plan.reviewPageAmount);
          }
          if (plan.fixationAmountType !== undefined) {
            setFixationAmountType(plan.fixationAmountType);
          }
          if (plan.fixationCustomPages !== undefined) {
            setFixationCustomPages(plan.fixationCustomPages);
          }
          if (plan.fixationRepetitions !== undefined) {
            setFixationRepetitions(plan.fixationRepetitions);
          }
          if (plan.fixationRepetitionMode !== undefined) {
            setFixationRepetitionMode(plan.fixationRepetitionMode);
          }
          if (plan.dailyFixationRepetitions !== undefined) {
            setDailyFixationRepetitions(plan.dailyFixationRepetitions);
          }
          if (plan.weeklyReviewRepetitions !== undefined) {
            setWeeklyReviewRepetitions(plan.weeklyReviewRepetitions);
          }
          if (plan.cumulativeReviewRepetitions !== undefined) {
            setCumulativeReviewRepetitions(plan.cumulativeReviewRepetitions);
          }
          if (plan.includeFixation !== undefined) {
            setIncludeFixation(plan.includeFixation);
          }
          if (plan.includeRecitation !== undefined) {
            setIncludeRecitation(plan.includeRecitation);
          }
          if (plan.includeListening !== undefined) {
            setIncludeListening(plan.includeListening);
          }
          if (plan.presetPlanId) {
            setReviewTab("presets");
            setSelectedPresetId(plan.presetPlanId);
            setReviewPlanMode(plan.presetPlanId === "fami_bi_shawq" ? "fami_bi_shawq" : "custom");
            if (plan.startJuz) setPresetStartJuz(plan.startJuz);
            if (plan.fixationRepetitions) setPresetRepetitions(plan.fixationRepetitions);
          } else if (plan.isFamiBiShawq) {
            setReviewTab("presets");
            setSelectedPresetId("fami_bi_shawq");
            setReviewPlanMode("fami_bi_shawq");
          } else if (plan.planType === "review") {
            setReviewTab("custom");
            setReviewPlanMode("custom");
          }
          if (plan.famiStartDay !== undefined) {
            setFamiStartDay(plan.famiStartDay);
          }
          if (plan.firstDayOfWeek !== undefined) {
            setFirstDayOfWeek(plan.firstDayOfWeek);
          }
          if (plan.startDate) {
            setStartDate(new Date(plan.startDate).toISOString().split("T")[0]);
          }
          if (plan.hasOldMemorization !== undefined) {
            setHasOldMemorization(plan.hasOldMemorization);
          }
          if (plan.oldMemorizationReviewMode !== undefined) {
            setOldMemReviewMode(plan.oldMemorizationReviewMode);
          }
          if (plan.oldMemorizationCustomDays !== undefined) {
            setOldMemCustomDays(plan.oldMemorizationCustomDays);
          }
          if (plan.oldMemorizationCustomAmountType !== undefined) {
            setOldMemCustomAmountType(plan.oldMemorizationCustomAmountType);
          }
          if (plan.oldMemorizationCustomAmountValue !== undefined) {
            setOldMemCustomAmountValue(plan.oldMemorizationCustomAmountValue);
          }
          if (plan.addAdhkar !== undefined) {
            setAddAdhkar(plan.addAdhkar);
          }
          if (plan.adhkarList !== undefined && plan.adhkarList.length > 0) {
            setAdhkarList(plan.adhkarList);
          }
          if (plan.isSevenCastlesDescending !== undefined) {
            setIsSevenCastlesDescending(plan.isSevenCastlesDescending);
          }
          if (plan.reviewTracks && plan.reviewTracks.length > 0) {
            const [mainTrack, ...additionalTracks] = plan.reviewTracks;
            if (mainTrack.reviewRangeMode !== undefined) {
              setReviewRangeMode(mainTrack.reviewRangeMode);
              setIsSpecificReview(mainTrack.reviewRangeMode !== "full");
            }
            if (mainTrack.reviewStartPage !== undefined) setReviewStartPage(mainTrack.reviewStartPage);
            if (mainTrack.reviewEndPage !== undefined) setReviewEndPage(mainTrack.reviewEndPage);
            if (mainTrack.selectedReviewJuzs !== undefined) setSelectedReviewJuzs(mainTrack.selectedReviewJuzs);
            if (mainTrack.selectedReviewSurahs !== undefined) setSelectedReviewSurahs(mainTrack.selectedReviewSurahs);
            if (mainTrack.reviewAmountType !== undefined) setReviewAmountType(mainTrack.reviewAmountType);
            if (mainTrack.reviewJuzAmount !== undefined) setReviewJuzAmount(mainTrack.reviewJuzAmount);
            if (mainTrack.reviewQuarterHizbAmount !== undefined) setReviewQuarterHizbAmount(mainTrack.reviewQuarterHizbAmount);
            if (mainTrack.reviewPageAmount !== undefined) setReviewPageAmount(mainTrack.reviewPageAmount);
            if (mainTrack.startJuz !== undefined) setReviewStartJuz(mainTrack.startJuz);
            setReviewTracks(additionalTracks);
          } else {
            if (plan.isSpecificReview !== undefined) {
              setIsSpecificReview(plan.isSpecificReview);
            }
            if (plan.reviewRangeMode !== undefined) {
              setReviewRangeMode(plan.reviewRangeMode);
            } else if (plan.isSpecificReview !== undefined) {
              setReviewRangeMode(plan.isSpecificReview ? "specific" : "full");
            }
            if (plan.reviewStartPage !== undefined) {
              setReviewStartPage(plan.reviewStartPage);
            }
            if (plan.reviewEndPage !== undefined) {
              setReviewEndPage(plan.reviewEndPage);
            }
            if (plan.selectedReviewJuzs !== undefined) {
              setSelectedReviewJuzs(plan.selectedReviewJuzs);
            }
            if (plan.selectedReviewSurahs !== undefined) {
              setSelectedReviewSurahs(plan.selectedReviewSurahs);
            }
            if (plan.startJuz !== undefined) {
              setReviewStartJuz(plan.startJuz);
            }
            setReviewTracks([]);
          }
          if (plan.isSpecificFixation !== undefined) {
            setIsSpecificFixation(plan.isSpecificFixation);
          }
          if (plan.fixationRangeMode !== undefined) {
            setFixationRangeMode(plan.fixationRangeMode);
          } else if (plan.isSpecificFixation !== undefined) {
            setFixationRangeMode(plan.isSpecificFixation ? "specific" : "full");
          }
          if (plan.fixationStartPage !== undefined) {
            setFixationStartPage(plan.fixationStartPage);
          }
          if (plan.fixationEndPage !== undefined) {
            setFixationEndPage(plan.fixationEndPage);
          }
          if (plan.selectedFixationJuzs !== undefined) {
            setSelectedFixationJuzs(plan.selectedFixationJuzs);
          }
          if (plan.selectedFixationSurahs !== undefined) {
            setSelectedFixationSurahs(plan.selectedFixationSurahs);
          }
          if (plan.fixationStartJuz !== undefined) {
            setFixationStartJuz(plan.fixationStartJuz);
          }

          if (plan.startSurah && plan.startAyah && plan.startAyah >= 1) {
            setUseExactStartAyah(true);
            setStartSurah(plan.startSurah);
            setStartAyah(plan.startAyah);
          }

          if (plan.hasOldMemorization) {
            if (plan.oldMemType) {
              setOldMemType(plan.oldMemType);
            }
            if (Array.isArray(plan.oldMemVerseRanges) && plan.oldMemVerseRanges.length > 0) {
              setOldMemVerseRanges(plan.oldMemVerseRanges);
            }

            if (plan.oldMemorizationRanges && plan.oldMemorizationRanges.length > 0) {
              setOldMemorizationRanges(plan.oldMemorizationRanges);
            } else if (plan.oldMemorizedPages && plan.oldMemorizedPages.length > 0) {
              const sorted = [...new Set(plan.oldMemorizedPages)].sort((a, b) => a - b);
              const derivedRanges: { start: number; end: number }[] = [];
              let curStart = sorted[0];
              let curEnd = sorted[0];
              for (let i = 1; i < sorted.length; i++) {
                if (sorted[i] === curEnd + 1) {
                  curEnd = sorted[i];
                } else {
                  derivedRanges.push({ start: curStart, end: curEnd });
                  curStart = sorted[i];
                  curEnd = sorted[i];
                }
              }
              derivedRanges.push({ start: curStart, end: curEnd });
              setOldMemorizationRanges(derivedRanges);
            }

            if (plan.oldMemorizedPages) {
              const savedType: "range" | "juz" | "surah" = plan.oldMemType || "range";
              const savedVerseRanges = Array.isArray(plan.oldMemVerseRanges) ? plan.oldMemVerseRanges : [];
              const savedRanges =
                plan.oldMemorizationRanges && plan.oldMemorizationRanges.length > 0
                  ? plan.oldMemorizationRanges
                  : (() => {
                      const sorted = [...new Set(plan.oldMemorizedPages)].sort((a, b) => a - b);
                      const derived: { start: number; end: number }[] = [];
                      if (sorted.length > 0) {
                        let curStart = sorted[0];
                        let curEnd = sorted[0];
                        for (let i = 1; i < sorted.length; i++) {
                          if (sorted[i] === curEnd + 1) {
                            curEnd = sorted[i];
                          } else {
                            derived.push({ start: curStart, end: curEnd });
                            curStart = sorted[i];
                            curEnd = sorted[i];
                          }
                        }
                        derived.push({ start: curStart, end: curEnd });
                      }
                      return derived;
                    })();

              const pagesSet = new Set(plan.oldMemorizedPages);
              const juzMatched: number[] = [];
              for (let j = 1; j <= 30; j++) {
                const r = JUZ_PAGES[j];
                if (r) {
                  let allIn = true;
                  for (let p = r.start; p <= r.end; p++) {
                    if (!pagesSet.has(p)) {
                      allIn = false;
                      break;
                    }
                  }
                  if (allIn) juzMatched.push(j);
                }
              }
              const savedSurahs =
                savedType === "surah" && Array.isArray(plan.oldMemSurahs)
                  ? plan.oldMemSurahs
                  : [];

              const cov = computeOldMemCoverage(
                savedType,
                savedRanges,
                juzMatched,
                savedSurahs,
                savedVerseRanges,
                JUZ_PAGES,
              );
              setSelectedOldJuzs(cov.fullJuzs);
              setSelectedOldSurahs(cov.fullSurahs);
              if (savedType === "range" && savedRanges.length === 0) {
                setOldMemorizationRanges(cov.fullPageRanges);
              }
            }
          }
          setIsLoaded(true);
        }
      });
    } else {
      setIsLoaded(true);
    }
  }, [isEditMode, id]);

  // Reset the initial load flag slightly after load is complete to allow the initial render
  // to run with the fetched values without being overwritten by automatic calculations
  useEffect(() => {
    if (isLoaded) {
      const timer = setTimeout(() => {
        isFirstRenderAfterLoad.current = false;
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [isLoaded]);

  const getCombinedOldPages = (): number[] => {
    const pagesSet = new Set<number>();

    if (oldMemType === "range") {
      oldMemorizationRanges.forEach((range) => {
        const start = Math.min(604, Math.max(1, Number(range.start) || 1));
        const end = Math.min(604, Math.max(1, Number(range.end) || 1));
        const minP = Math.min(start, end);
        const maxP = Math.max(start, end);
        for (let p = minP; p <= maxP; p++) {
          pagesSet.add(p);
        }
      });
    } else if (oldMemType === "juz") {
      selectedOldJuzs.forEach((j) => {
        const range = JUZ_PAGES[j];
        if (range) {
          for (let p = range.start; p <= range.end; p++) {
            pagesSet.add(p);
          }
        }
      });
    } else if (oldMemType === "surah") {
      selectedOldSurahs.forEach((name) => {
        const s = SURAH_METADATAList.find((item) => item.name === name);
        if (s) {
          for (let p = s.startPage; p <= s.endPage; p++) {
            pagesSet.add(p);
          }
        }
      });
    }

    // Include pages touched by any partial-surah ayah ranges (kept exact by engine via oldMemVerseRanges)
    oldMemVerseRanges.forEach((vr) => {
      getPagesForVerseRange(vr.surah, vr.start, vr.end).forEach((p) => {
        pagesSet.add(p);
      });
    });

    return Array.from(pagesSet).sort((a, b) => a - b);
  };

  const toggleJuzToMemorize = (num: number) => {
    setSelectedJuzsToMemorize((prev) => {
      if (prev.includes(num)) {
        // Must keep at least one selected
        const filtered = prev.filter((x) => x !== num);
        return filtered.length > 0 ? filtered : prev;
      } else {
        return [...prev, num].sort((a, b) => a - b);
      }
    });
  };

  const getCombinedReviewPages = (): number[] => {
    if (reviewRangeMode === "custom_pages") {
      const pages: number[] = [];
      const start = Math.min(604, Math.max(1, reviewStartPage));
      const end = Math.min(604, Math.max(1, reviewEndPage));
      const minP = Math.min(start, end);
      const maxP = Math.max(start, end);
      for (let p = minP; p <= maxP; p++) {
        pages.push(p);
      }
      return pages;
    }

    const pagesSet = new Set<number>();

    selectedReviewJuzs.forEach((j) => {
      const range = JUZ_PAGES[j];
      if (range) {
        for (let p = range.start; p <= range.end; p++) {
          pagesSet.add(p);
        }
      }
    });

    selectedReviewSurahs.forEach((name) => {
      const s = SURAH_METADATAList.find((item) => item.name === name);
      if (s) {
        for (let p = s.startPage; p <= s.endPage; p++) {
          pagesSet.add(p);
        }
      }
    });

    return Array.from(pagesSet).sort((a, b) => a - b);
  };

  const getCombinedPagesForTrack = (track: any): number[] => {
    if (track.reviewRangeMode === "custom_pages") {
      const pages: number[] = [];
      const start = Math.min(604, Math.max(1, track.reviewStartPage || 1));
      const end = Math.min(604, Math.max(1, track.reviewEndPage || 604));
      const minP = Math.min(start, end);
      const maxP = Math.max(start, end);
      for (let p = minP; p <= maxP; p++) {
        pages.push(p);
      }
      return pages;
    }

    const pagesSet = new Set<number>();

    (track.selectedReviewJuzs || []).forEach((j: number) => {
      const range = JUZ_PAGES[j];
      if (range) {
        for (let p = range.start; p <= range.end; p++) {
          pagesSet.add(p);
        }
      }
    });

    (track.selectedReviewSurahs || []).forEach((name: string) => {
      const s = SURAH_METADATAList.find((item) => item.name === name);
      if (s) {
        for (let p = s.startPage; p <= s.endPage; p++) {
          pagesSet.add(p);
        }
      }
    });

    return Array.from(pagesSet).sort((a, b) => a - b);
  };

  const toggleReviewJuz = (num: number) => {
    setSelectedReviewJuzs((prev) => {
      if (prev.includes(num)) {
        return prev.filter((x) => x !== num);
      } else {
        return [...prev, num].sort((a, b) => a - b);
      }
    });
  };

  const toggleReviewSurah = (name: string) => {
    setSelectedReviewSurahs((prev) => {
      if (prev.includes(name)) {
        return prev.filter((x) => x !== name);
      } else {
        return [...prev, name];
      }
    });
  };

  const getCombinedFixationPages = (): number[] => {
    if (fixationRangeMode === "custom_pages") {
      const pages: number[] = [];
      const start = Math.min(604, Math.max(1, fixationStartPage));
      const end = Math.min(604, Math.max(1, fixationEndPage));
      const minP = Math.min(start, end);
      const maxP = Math.max(start, end);
      for (let p = minP; p <= maxP; p++) {
        pages.push(p);
      }
      return pages;
    }

    const pagesSet = new Set<number>();

    selectedFixationJuzs.forEach((j) => {
      const range = JUZ_PAGES[j];
      if (range) {
        for (let p = range.start; p <= range.end; p++) {
          pagesSet.add(p);
        }
      }
    });

    selectedFixationSurahs.forEach((name) => {
      const s = SURAH_METADATAList.find((item) => item.name === name);
      if (s) {
        for (let p = s.startPage; p <= s.endPage; p++) {
          pagesSet.add(p);
        }
      }
    });

    return Array.from(pagesSet).sort((a, b) => a - b);
  };

  const toggleFixationJuz = (num: number) => {
    setSelectedFixationJuzs((prev) => {
      if (prev.includes(num)) {
        return prev.filter((x) => x !== num);
      } else {
        return [...prev, num].sort((a, b) => a - b);
      }
    });
  };

  const toggleFixationSurah = (name: string) => {
    setSelectedFixationSurahs((prev) => {
      if (prev.includes(name)) {
        return prev.filter((x) => x !== name);
      } else {
        return [...prev, name];
      }
    });
  };

  const getCombinedMemorizationPages = (): number[] => {
    const pagesSet = new Set<number>();

    if (planType === "juz") {
      if (juzPlanStartMode === "juz") {
        selectedJuzsToMemorize.forEach((j) => {
          const range = JUZ_PAGES[j];
          if (range) {
            for (let p = range.start; p <= range.end; p++) {
              pagesSet.add(p);
            }
          }
        });
      } else if (juzPlanStartMode === "surah") {
        selectedJuzSurahs.forEach((name) => {
          const s = SURAH_METADATAList.find((item) => item.name === name);
          if (s) {
            for (let p = s.startPage; p <= s.endPage; p++) {
              pagesSet.add(p);
            }
          }
        });
      } else if (juzPlanStartMode === "page") {
        const start = Math.min(604, Math.max(1, startPage));
        const end = Math.min(604, Math.max(1, endPage));
        const minP = Math.min(start, end);
        const maxP = Math.max(start, end);
        for (let p = minP; p <= maxP; p++) {
          pagesSet.add(p);
        }
      }
    } else if (planType === "flexible" || planType === "global_preset") {
      const start = Math.min(604, Math.max(1, startPage));
      const end = Math.min(604, Math.max(1, endPage));
      const minP = Math.min(start, end);
      const maxP = Math.max(start, end);
      for (let p = minP; p <= maxP; p++) {
        pagesSet.add(p);
      }
    }
    const isDesc = (planType === "seven_castles" || planType === "juz" || planType === "global_preset") && isSevenCastlesDescending;
    return Array.from(pagesSet).sort((a, b) => isDesc ? b - a : a - b);
  };

  const oldPagesCount = getCombinedOldPages().length;

  const DAYS_AR = [
    "الأحد",
    "الإثنين",
    "الثلاثاء",
    "الأربعاء",
    "الخميس",
    "الجمعة",
    "السبت",
  ];

  const getPagesPerDay = (amount: DailyAmount): number => {
    switch (amount) {
      case DailyAmount.QUARTER_PAGE:
        return 0.25;
      case DailyAmount.HALF_PAGE:
        return 0.5;
      case DailyAmount.ONE_PAGE:
        return 1.0;
      case DailyAmount.TWO_PAGES:
        return 2.0;
      case DailyAmount.QUARTER_HIZB:
        return 2.5;
      case DailyAmount.THREE_PAGES:
        return 3.0;
      case DailyAmount.FOUR_PAGES:
        return 4.0;
      case DailyAmount.FIVE_PAGES:
        return 5.0;
      default:
        return 1.0;
    }
  };

  const dailyAmountLabels: Record<DailyAmount, string> = {
    [DailyAmount.QUARTER_PAGE]: "ربع صفحة",
    [DailyAmount.HALF_PAGE]: "نصف صفحة",
    [DailyAmount.ONE_PAGE]: "صفحة واحدة",
    [DailyAmount.TWO_PAGES]: "صفحتان",
    [DailyAmount.QUARTER_HIZB]: "ربع حزب (صفحتان ونصف)",
    [DailyAmount.THREE_PAGES]: "٣ صفحات",
    [DailyAmount.FOUR_PAGES]: "٤ صفحات",
    [DailyAmount.FIVE_PAGES]: "٥ صفحات",
    [DailyAmount.JUZ_PER_PLAN]: "جزء لكل خطة (مقسم بالسور)",
  };

  const getPlanTypeLabel = () => {
    if (mainPlanType === "review") {
      if (reviewTab === "presets") {
        const found = PRESET_PLANS.find(p => p.id === selectedPresetId);
        return found ? found.title : "خطة جاهزة معتمدة";
      }
      return "خطة مراجعة وتثبيت مخصصة";
    }
    if (planType === "seven_castles") {
      return "خطة القلاع السبع لتثبيت جزء";
    }
    if (planType === "juz") {
      return "خطة حفظ الأجزاء المحددة";
    }
    if (planType === "flexible") {
      return "خطة مرنة (صفحات مخصصة)";
    }
    if (planType === "global_preset") {
      const found = GLOBAL_MEMORIZATION_PRESETS.find(p => p.id === selectedGlobalPresetId);
      return found ? found.title : "خطة حفظ جاهزة عالمية معتمدة";
    }
    return "";
  };

  const getNewMemorizationSummary = () => {
    if (mainPlanType !== "memorization") return "لا يوجد (خطة مراجعة فقط)";
    if (planType === "seven_castles" && dailyAmount === DailyAmount.JUZ_PER_PLAN) {
      const activeJuz = juz >= 28 && juz <= 30 ? juz : 29;
      const juzTitle = activeJuz === 28 ? "الجزء ٢٨ (قد سمع)" : activeJuz === 29 ? "الجزء ٢٩ (تبارك)" : "الجزء ٣٠ (عمّ)";
      const dirLabel = isSevenCastlesDescending ? "تنازلياً (من نهاية الجزء إلى بدايته)" : "تصاعدياً (من بداية الجزء إلى نهايته)";
      return `${juzTitle} كاملاً مقسماً بالسور على ٤ أيام حفظ أسبوعياً — ${dirLabel}`;
    }
    let rangeText = `من صفحة ${startPage} إلى صفحة ${endPage}`;
    const totalPages = Math.abs(endPage - startPage) + 1;
    const directionText =
      (planType === "seven_castles" || planType === "juz") && isSevenCastlesDescending
        ? " - اتجاه تنازلي (من النهاية إلى البداية)"
        : "";
    return `${rangeText} (إجمالي ${totalPages} صفحة)${directionText}`;
  };

  const getOldMemorizationSummary = () => {
    if (mainPlanType !== "memorization") return "غير محدد (خطة مراجعة مستقلة)";
    if (!hasOldMemorization || oldPagesCount === 0) {
      return "لا يوجد محفوظ قديم تم تحديده في هذه الخطة";
    }
    const partsCount = (oldPagesCount / 20).toFixed(1);
    const reviewModeText =
      oldMemReviewMode === "custom_days"
        ? `مقسمة على ${oldMemCustomDays} يوم مراجعة مخصص`
        : "تلقائي حسب الخطة";
    return `تم تحديد ${oldPagesCount} صفحة للمراجعة (حوالي ${partsCount} جزء) - ${reviewModeText}`;
  };

  const getExpectedDuration = () => {
    if (mainPlanType === "review") {
      if (reviewTab === "presets") {
        if (selectedPresetId === "fami_bi_shawq") {
          return "٧ أيام لكل دورة ختمة كاملة (تتجدد وتستمر أسبوعياً تلقائياً)";
        }
        if (selectedPresetId === "shinqiti_fiftieth") {
          return "صفحة واحدة يومياً مكررة ٥٠ مرة (١٠ دبر كل صلاة مكتوبة) لرسوخ كالفاتحة";
        }
        if (selectedPresetId === "moroccan_hizb_ratib") {
          return "٣٠ يوماً لكل ختمة كاملة (حزب بعد الفجر + حزب بعد المغرب - ختمة شهرية مستمرة)";
        }
        if (selectedPresetId === "ottoman_system") {
          return "١٢ يوماً لكل ختمة كاملة (٥٠ صفحة / جزأين ونصف يومياً بنظام القوس والتراكم)";
        }
        if (selectedPresetId === "king_fahd_majlis") {
          return "١٥ يوماً لسرد المحفوظ القديم (جزأين يومياً) + حزب قريب مكرر ٣ مرات للتثبيت";
        }
        if (selectedPresetId === "khatm_6_days") {
          return "٦ أيام لكل ختمة كاملة (٥ أجزاء يومياً - ٥ ختمات شهرياً)";
        }
        if (selectedPresetId === "khatm_10_days") {
          return "١٠ أيام لكل ختمة كاملة (٣ أجزاء يومياً - ٣ ختمات شهرياً)";
        }
        if (selectedPresetId === "khatm_14_days") {
          return "١٤ يوماً لكل ختمة كاملة (٤٣ صفحة يومياً - ختمتان دقيقتان شهرياً)";
        }
        if (selectedPresetId === "khatm_15_days") {
          return "١٥ يوماً لكل ختمة (جزأين يومياً - ختمتان شهرياً)";
        }
        if (selectedPresetId === "khatm_30_days") {
          return "٣٠ يوماً لكل ختمة كاملة (جزء واحد يومياً - ختمة شهرية دائمة)";
        }
        if (selectedPresetId === "khatm_40_days") {
          return "٤٠ يوماً لكل ختمة كاملة (١٥ صفحة يومياً بتؤدة وهدوء للمشغولين - ٩ ختمات سنوياً)";
        }
        if (selectedPresetId === "deep_hizb_5x") {
          return "٦٠ يوماً لدورة التثبيت العميق للمصحف (حزب يومياً مكرر ٥ مرات)";
        }
        if (selectedPresetId === "deep_two_quarters_4x") {
          return "١٢٠ يوماً لدورة التثبيت المركز (ربعان يومياً مكرران ٤ مرات)";
        }
        if (selectedPresetId === "dual_review_fixation") {
          return "دورة مراجعة كل ١٠ أيام مع تثبيت تراكمي يومي مستمر";
        }
        if (selectedPresetId === "mufassal_fixation") {
          return "٦ أيام لكل دورة تثبيت لأجزاء المفصل (تتكرر دورياً)";
        }
      }
      const isSpec = reviewRangeMode !== "full";
      const reviewPagesCount = isSpec ? getCombinedReviewPages().length : 604;

      let dailyPages =
        reviewAmountType === "pages"
          ? reviewPageAmount || 10
          : reviewAmountType === "quarter_hizb"
            ? (reviewQuarterHizbAmount || 1) * 2.5
            : (reviewJuzAmount || 1) * 20;
      let targetPagesCount = reviewPagesCount;
      if (includeFixation && fixationAmountType) {
        const isSpecFix = fixationRangeMode !== "full";
        targetPagesCount = isSpecFix ? getCombinedFixationPages().length : 604;
        switch (fixationAmountType) {
          case "juz":
            dailyPages = 20;
            break;
          case "hizb":
            dailyPages = 10;
            break;
          case "half_hizb":
            dailyPages = 5;
            break;
          case "quarter_hizb":
            dailyPages = 2.5;
            break;
          case "two_pages":
            dailyPages = 2;
            break;
          case "page":
            dailyPages = 1;
            break;
          case "custom_pages":
            dailyPages = Math.max(1, Number(fixationCustomPages) || 3);
            break;
        }
      }

      const daysNeeded = Math.ceil(targetPagesCount / dailyPages);
      const weeksNeeded = Math.ceil(daysNeeded / 7);

      if (includeFixation) {
        return `${daysNeeded} يوماً لختم الخطة وإنهاء التثبيت والتكرار (بمعدل حوالي ${weeksNeeded} أسابيع)`;
      } else {
        return `${daysNeeded} يوماً لختم دورة مراجعة واحدة (بمعدل حوالي ${weeksNeeded} أسابيع)`;
      }
    }

    if (planType === "seven_castles") {
      if (dailyAmount === DailyAmount.JUZ_PER_PLAN) {
        if (juz === 28) {
          return "9 أسابيع لحفظ وتثبيت الجزء ٢٨ (قد سمع) كاملاً عبر 6 قلاع (سورة كاملة كل أسبوع مقسمة على 4 أيام حفظ)";
        }
        if (juz === 30) {
          return "9 أسابيع لحفظ وتثبيت الجزء ٣٠ (عمّ) كاملاً عبر 6 قلاع (بتدرج من صفحة يومياً لآخر 4 صفحات حتى السور الطويلة)";
        }
        return "11 أسبوعاً لحفظ وتثبيت الجزء ٢٩ (تبارك) كاملاً عبر القلاع السبع (سورة كاملة كل أسبوع مقسمة على 4 أيام حفظ)";
      }
      return "11 أسبوعاً للتثبيت والختم المتقن للقلاع السبع (6 أيام حفظ لكل قلعة)";
    }

    const totalPages = Math.abs(endPage - startPage) + 1;
    const pagesPerDay = getPagesPerDay(dailyAmount);

    if (planType === "flexible") {
      if (flexibleDurationMode === "weeks" && flexibleDurationWeeks) {
        return `${flexibleDurationWeeks} أسبوع (محددة يدوياً حسب التخصيص)`;
      }
      if (flexibleDurationMode === "range" && flexibleEndDate) {
        const diffTime = Math.abs(
          new Date(flexibleEndDate).getTime() - new Date(startDate).getTime(),
        );
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        const diffWeeks = Math.ceil(diffDays / 7);
        return `${diffWeeks} أسبوع تقريباً (حتى تاريخ ${new Date(flexibleEndDate).toLocaleDateString("ar-EG")})`;
      }
      // calculate based on active memorization days in config
      const activeMemDays = Object.values(flexibleDayConfigs).filter(
        (d: FlexibleDayConfig) => d.hasMemorization,
      ).length;
      if (activeMemDays > 0) {
        const pagesPerWeek = pagesPerDay * activeMemDays;
        const weeks = Math.ceil(totalPages / pagesPerWeek);
        return `حوالي ${weeks} أسبوع (بناءً على ${activeMemDays} أيام حفظ أسبوعياً)`;
      }
      return "يُرجى تفعيل يوم حفظ واحد على الأقل لحساب المدة!";
    }

    if (planType === "global_preset") {
      const activePreset = GLOBAL_MEMORIZATION_PRESETS.find(p => p.id === selectedGlobalPresetId) || GLOBAL_MEMORIZATION_PRESETS[0];
      const pagesPerWeek = pagesPerDay * 5;
      const weeks = Math.ceil(totalPages / pagesPerWeek);
      return `حوالي ${weeks} أسبوع (بمعدل 5 أيام حفظ وتثبيت أسبوعياً وفق منهج ${activePreset.title})`;
    }

    // standard juz plan (5 days memorization per week)
    const pagesPerWeek = pagesPerDay * 5;
    const weeks = Math.ceil(totalPages / pagesPerWeek);
    return `حوالي ${weeks} أسبوع (بمعدل 5 أيام حفظ أسبوعيًا وكل أسبوع يكتمل فيه حفظ مقدار ${pagesPerWeek} صفحة)`;
  };

  const getPlanMechanismExplanation = () => {
    if (mainPlanType === "review") {
      if (reviewTab === "presets") {
        const found = PRESET_PLANS.find(p => p.id === selectedPresetId);
        if (found) return found.fullDesc;
      }
      return "هذه الخطة تركز بالكامل على مراجعة وتكرار وتثبيت محفوظك الحالي بشكل مستمر بدون تداخل للحفظ الجديد. ستحصل على مهام يومية لقراءة ومراجعة وتصحيح المقدار المحدد.";
    }
    if (planType === "seven_castles") {
      return "تعتمد التثبيت المكثف عبر تقسيم حفظ الجزء الواحد إلى 7 قلاع متتالية. يتضمن حفظ أجزاء صغيرة ومراجعتها المستمرة على مدار أيام الأسبوع حتى يتم التثبيت والختم المتقن.";
    }
    if (planType === "juz") {
      return "منهجية الحفظ المنهجي تقسم كل أسبوع من الخطة إلى: 5 أيام لحفظ مقدار جديد يومي وتثبيته مباشرة، يليه يوم للمراجعة الأسبوعية، ثم يوم للمراجعة والتثبيت التراكمي والتسميع، وتحتوي الخطة على مراجعة المحفوظ القريب ومراجعة المحفوظ القديم.";
    }
    if (planType === "flexible") {
      return "خطة مخصصة ومرنة تتيح لك اختيار وتفصيل أيام الحفظ الدقيق وأيام التراكمي وتثبيت القريب والبعيد بما يتلاءم مع أسلوب حياتك وجدول أوقاتك اليومي.";
    }
    if (planType === "global_preset") {
      const found = GLOBAL_MEMORIZATION_PRESETS.find(p => p.id === selectedGlobalPresetId);
      return found ? found.fullDesc : "منهج حفظ عالمي معتمد يجمع بين الحفظ الجديد، والتثبيت بالتكرار، ومراجعة القريب، ومراجعة البعيد بالتدوير الدوري.";
    }
    return "";
  };

  const getDayOfWeek = (dateStr: string): number => {
    if (!dateStr) return -1;
    const [year, month, day] = dateStr.split("-").map(Number);
    const d = new Date(year, month - 1, day);
    return d.getDay();
  };

  const getNearestMatchingDate = (
    baseDateStr: string,
    targetDayOfWeek: number,
  ): string => {
    const [year, month, day] = baseDateStr.split("-").map(Number);
    const d = new Date(year, month - 1, day);
    const currentDayOfWeek = d.getDay();
    let adjustDays = targetDayOfWeek - currentDayOfWeek;
    if (adjustDays > 3) adjustDays -= 7;
    else if (adjustDays < -3) adjustDays += 7;
    d.setDate(d.getDate() + adjustDays);

    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const rDay = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${rDay}`;
  };

  const dateDayOfWeek = getDayOfWeek(startDate);
  const isDateValid = dateDayOfWeek === firstDayOfWeek;

  const isSelectionValid = (() => {
    if (mainPlanType === "memorization" && planType === "juz") {
      if (juzPlanStartMode === "juz") {
        return selectedJuzsToMemorize.length > 0;
      } else if (juzPlanStartMode === "surah") {
        return selectedJuzSurahs.length > 0;
      }
    }
    return true;
  })();

  const canProceed = isDateValid && isSelectionValid;

  // Keep start date aligned to the selected first day of the week when firstDayOfWeek changes
  useEffect(() => {
    if (isEditMode && !isLoaded) return;
    if (isEditMode && isFirstRenderAfterLoad.current) return;
    if (startDate) {
      const adjusted = getNearestMatchingDate(startDate, firstDayOfWeek);
      if (adjusted !== startDate) {
        setStartDate(adjusted);
      }
    }
  }, [firstDayOfWeek, isLoaded, isEditMode]);

  // Reset dailyAmount if leaving seven_castles while JUZ_PER_PLAN is selected, and enforce Juz 28-30 when JUZ_PER_PLAN is active
  useEffect(() => {
    if (isEditMode && !isLoaded) return;
    if (isEditMode && isFirstRenderAfterLoad.current) return;
    if (planType !== "seven_castles" && dailyAmount === DailyAmount.JUZ_PER_PLAN) {
      setDailyAmount(DailyAmount.ONE_PAGE);
    } else if (planType === "seven_castles" && dailyAmount === DailyAmount.JUZ_PER_PLAN) {
      if (sevenCastlesStartMode !== "juz") {
        setSevenCastlesStartMode("juz");
      }
      if (juz < 28 || juz > 30) {
        setJuz(29);
      }
    }
  }, [planType, dailyAmount, sevenCastlesStartMode, juz, isLoaded, isEditMode]);

  // Update pages when juz or selectedJuzsToMemorize changes
  useEffect(() => {
    if (isEditMode && !isLoaded) return;
    if (isEditMode && isFirstRenderAfterLoad.current) return;
    if (mainPlanType === "memorization") {
      if (
        planType === "seven_castles" &&
        (sevenCastlesStartMode === "juz" || dailyAmount === DailyAmount.JUZ_PER_PLAN) &&
        JUZ_PAGES[juz]
      ) {
        if (isSevenCastlesDescending) {
          setStartPage(JUZ_PAGES[juz].end);
          if (dailyAmount === DailyAmount.JUZ_PER_PLAN) {
            setEndPage(JUZ_PAGES[juz].start);
          }
        } else {
          setStartPage(JUZ_PAGES[juz].start);
          if (dailyAmount === DailyAmount.JUZ_PER_PLAN) {
            setEndPage(JUZ_PAGES[juz].end);
          }
        }
      } else if (
        (planType === "juz" || planType === "flexible") &&
        selectedJuzsToMemorize.length > 0
      ) {
        const sorted = [...selectedJuzsToMemorize].sort((a, b) => a - b);
        const firstJuz = sorted[0];
        const lastJuz = sorted[sorted.length - 1];
        if (JUZ_PAGES[firstJuz] && JUZ_PAGES[lastJuz]) {
          if (planType === "juz" && isSevenCastlesDescending) {
            setStartPage(JUZ_PAGES[lastJuz].end);
            setEndPage(JUZ_PAGES[firstJuz].start);
          } else {
            setStartPage(JUZ_PAGES[firstJuz].start);
            setEndPage(JUZ_PAGES[lastJuz].end);
          }
        }
      } else if (
        planType === "juz" &&
        juzPlanStartMode === "surah" &&
        selectedJuzSurahs.length > 0
      ) {
        const pages: number[] = [];
        selectedJuzSurahs.forEach((name) => {
          const s = SURAH_METADATAList.find((item) => item.name === name);
          if (s) {
            for (let p = s.startPage; p <= s.endPage; p++) {
              pages.push(p);
            }
          }
        });
        if (pages.length > 0) {
          const minP = Math.min(...pages);
          const maxP = Math.max(...pages);
          if (isSevenCastlesDescending) {
            setStartPage(maxP);
            setEndPage(minP);
          } else {
            setStartPage(minP);
            setEndPage(maxP);
          }
        }
      }
    }
  }, [
    juz,
    selectedJuzsToMemorize,
    selectedJuzSurahs,
    juzPlanStartMode,
    planType,
    mainPlanType,
    isSevenCastlesDescending,
    sevenCastlesStartMode,
    dailyAmount,
    isLoaded,
    isEditMode,
  ]);

  // Update endPage for seven castles plan based on startPage and dailyAmount
  useEffect(() => {
    if (isEditMode && !isLoaded) return;
    if (isEditMode && isFirstRenderAfterLoad.current) return;
    if (mainPlanType === "memorization" && planType === "seven_castles") {
      if (dailyAmount === DailyAmount.JUZ_PER_PLAN) {
        const activeJuz = juz >= 28 && juz <= 30 ? juz : 29;
        const range = JUZ_PAGES[activeJuz] || JUZ_PAGES[29];
        if (isSevenCastlesDescending) {
          setStartPage(range.end);
          setEndPage(range.start);
        } else {
          setStartPage(range.start);
          setEndPage(range.end);
        }
        return;
      }

      let multiplier = 42;
      if (dailyAmount === DailyAmount.QUARTER_PAGE) multiplier = 11;
      if (dailyAmount === DailyAmount.HALF_PAGE) multiplier = 21;
      if (dailyAmount === DailyAmount.TWO_PAGES) multiplier = 84;
      if (dailyAmount === DailyAmount.QUARTER_HIZB) multiplier = 105;
      if (dailyAmount === DailyAmount.THREE_PAGES) multiplier = 126;
      if (dailyAmount === DailyAmount.FOUR_PAGES) multiplier = 168;
      if (dailyAmount === DailyAmount.FIVE_PAGES) multiplier = 210;

      if (isSevenCastlesDescending) {
        const calculatedEnd = startPage - multiplier + 1;
        setEndPage(Math.max(calculatedEnd, 1));
      } else {
        const calculatedEnd = startPage + multiplier - 1;
        setEndPage(Math.min(calculatedEnd, 604));
      }
    }
  }, [
    planType,
    startPage,
    dailyAmount,
    mainPlanType,
    isSevenCastlesDescending,
    juz,
    isLoaded,
    isEditMode,
  ]);

  const handleSave = async () => {
    if (!isDateValid) return;
    setSaveError(null);

    // Validate that at least one juz or surah is selected when planType is "juz"
    if (mainPlanType === "memorization" && planType === "juz") {
      if (juzPlanStartMode === "juz" && selectedJuzsToMemorize.length === 0) {
        setSaveError("يرجى تحديد جزء واحد على الأقل للحفظ.");
        return;
      }
      if (juzPlanStartMode === "surah" && selectedJuzSurahs.length === 0) {
        setSaveError("يرجى تحديد سورة واحدة على الأقل للحفظ.");
        return;
      }
    }

    setIsSaving(true);
    let planData: any;

    let finalName = planName.trim();
    if (!finalName) {
       const existingPlans = await db.plans.toArray();
       let prefix = "خطة مراجعة";
       if (mainPlanType === "memorization") {
         prefix = "خطة حفظ";
       } else if (reviewTab === "presets") {
         const foundPreset = PRESET_PLANS.find(p => p.id === selectedPresetId);
         prefix = foundPreset ? foundPreset.title : "خطة مراجعة جاهزة";
       } else {
         prefix = "خطة مراجعة وتثبيت";
       }
       
       if (isEditMode && id) {
          const currentPlan = existingPlans.find(p => p.id === Number(id));
          if (currentPlan && currentPlan.name && currentPlan.name.startsWith(prefix)) {
             finalName = currentPlan.name;
          }
       }
       
       if (!finalName) {
           let maxNum = 0;
           existingPlans.forEach(p => {
               if (p.name && p.name.startsWith(prefix)) {
                   const numMatch = p.name.match(/\d+/);
                   if (numMatch) {
                       const num = parseInt(numMatch[0]);
                       if (num > maxNum) maxNum = num;
                   }
               }
           });
           finalName = `${prefix} ${maxNum + 1}`;
       }
    }

    const sharedData = {
      name: finalName,
      addAdhkar,
      adhkarList: addAdhkar
        ? adhkarList.filter((a) => a.dhikr.trim() !== "")
        : undefined,
    };

    if (mainPlanType === "memorization") {
      const isGlobalPreset = planType === "global_preset";
      const selectedGlobalPreset =
        GLOBAL_MEMORIZATION_PRESETS.find((p) => p.id === selectedGlobalPresetId) ||
        GLOBAL_MEMORIZATION_PRESETS[0];

      planData = {
        ...sharedData,
        planType: "memorization",
        isGlobalPresetMemorization: isGlobalPreset,
        presetPlanId: isGlobalPreset ? selectedGlobalPreset.id : undefined,
        presetName: isGlobalPreset ? selectedGlobalPreset.title : undefined,
        nearReviewPagesCount: isGlobalPreset ? selectedGlobalPreset.nearReviewPagesCount : undefined,
        distantReviewDailyAmount: isGlobalPreset ? selectedGlobalPreset.distantReviewDailyAmount : undefined,
        juzNumber:
          planType === "juz"
            ? selectedJuzsToMemorize[0] || 1
            : planType === "seven_castles"
              ? sevenCastlesStartMode === "page"
                ? getJuzForPage(Number(startPage))
                : juz
              : undefined,
        selectedJuzsToMemorize:
          planType === "juz" || planType === "flexible"
            ? selectedJuzsToMemorize
            : undefined,
        startPage: Number(startPage),
        endPage: Number(endPage),
        dailyAmount,
        fixationRepetitions,
        fixationRepetitionMode,
        dailyFixationRepetitions,
        weeklyReviewRepetitions,
        cumulativeReviewRepetitions,
        firstDayOfWeek,
        startDate: new Date(startDate).toISOString(),
        hasOldMemorization,
        oldMemorizationReviewMode: hasOldMemorization
          ? oldMemReviewMode
          : "auto",
        oldMemorizationCustomDays:
          hasOldMemorization && oldMemReviewMode === "custom_days"
            ? oldMemCustomDays
            : undefined,
        oldMemorizationCustomAmountType:
          hasOldMemorization && oldMemReviewMode === "custom_amount"
            ? oldMemCustomAmountType
            : undefined,
        oldMemorizationCustomAmountValue:
          hasOldMemorization && oldMemReviewMode === "custom_amount"
            ? oldMemCustomAmountValue
            : undefined,
        oldMemorizedPages: hasOldMemorization ? getCombinedOldPages() : [],
        oldMemType: hasOldMemorization ? oldMemType : undefined,
        oldMemorizationRanges:
          hasOldMemorization && oldMemType === "range"
            ? oldMemorizationRanges
            : undefined,
        oldMemSurahs: hasOldMemorization && oldMemType === "surah" ? selectedOldSurahs : undefined,
        oldMemVerseRanges:
          hasOldMemorization && oldMemVerseRanges.length > 0
            ? oldMemVerseRanges.map((vr) => ({
                surah: vr.surah,
                start: Math.min(vr.start, vr.end),
                end: Math.max(vr.start, vr.end),
              }))
            : undefined,
        startSurah:
          useExactStartAyah && startSurah && dailyAmount !== DailyAmount.JUZ_PER_PLAN
            ? startSurah
            : undefined,
        startAyah:
          useExactStartAyah && startSurah && dailyAmount !== DailyAmount.JUZ_PER_PLAN
            ? Math.max(1, Number(startAyah) || 1)
            : undefined,
        isSevenCastles: planType === "seven_castles",
        isSevenCastlesDescending:
          (planType === "seven_castles" || planType === "juz" || planType === "global_preset") ? isSevenCastlesDescending : false,
        sevenCastlesStartMode:
          planType === "seven_castles" ? sevenCastlesStartMode : undefined,
        isFlexible: planType === "flexible",
        flexibleDayConfigs:
          planType === "flexible" ? flexibleDayConfigs : undefined,
        flexibleDurationMode:
          planType === "flexible" ? flexibleDurationMode : undefined,
        flexibleDurationWeeks:
          planType === "flexible" && flexibleDurationMode === "weeks"
            ? Number(flexibleDurationWeeks)
            : undefined,
        flexibleEndDate:
          planType === "flexible" &&
          flexibleDurationMode === "range" &&
          flexibleEndDate
            ? new Date(flexibleEndDate).toISOString()
            : undefined,
        flexibleStartMode:
          planType === "flexible" ? flexibleStartMode : undefined,
        juzPlanStartMode: planType === "juz" ? juzPlanStartMode : undefined,
        selectedJuzSurahs: planType === "juz" ? selectedJuzSurahs : undefined,
        memorizationTargetPages:
          planType === "juz" || planType === "flexible" || planType === "global_preset"
            ? getCombinedMemorizationPages()
            : undefined,
      };
    } else {
      if (reviewTab === "presets") {
        if (selectedPresetId === "fami_bi_shawq") {
          planData = {
            ...sharedData,
            planType: "review",
            isFamiBiShawq: true,
            famiStartDay: famiStartDay,
            presetPlanId: "fami_bi_shawq",
            presetName: "خطة فمي بشوق (الختمة الأسبوعية)",
            continuousReview: true,
            isSpecificReview: false,
            startPage: 1,
            endPage: 604,
            dailyAmount: DailyAmount.ONE_PAGE,
            includeFixation: false,
            includeRecitation: false,
            includeListening: false,
            firstDayOfWeek,
            startDate: new Date(startDate).toISOString(),
          };
        } else if (selectedPresetId === "khatm_10_days") {
          planData = {
            ...sharedData,
            planType: "review",
            presetPlanId: "khatm_10_days",
            presetName: "خطة ختم كل 10 أيام (3 أجزاء يومياً)",
            continuousReview: true,
            isSpecificReview: false,
            reviewRangeMode: "full",
            reviewAmountType: "juz",
            reviewJuzAmount: 3,
            startJuz: Number(presetStartJuz || 1),
            startPage: 1,
            endPage: 604,
            dailyAmount: DailyAmount.ONE_PAGE,
            includeFixation: false,
            includeRecitation: false,
            includeListening: false,
            firstDayOfWeek,
            startDate: new Date(startDate).toISOString(),
          };
        } else if (selectedPresetId === "khatm_6_days") {
          planData = {
            ...sharedData,
            planType: "review",
            presetPlanId: "khatm_6_days",
            presetName: "خطة كبار الحفاظ (ختم كل 6 أيام - 5 أجزاء)",
            continuousReview: true,
            isSpecificReview: false,
            reviewRangeMode: "full",
            reviewAmountType: "juz",
            reviewJuzAmount: 5,
            startJuz: Number(presetStartJuz || 1),
            startPage: 1,
            endPage: 604,
            dailyAmount: DailyAmount.ONE_PAGE,
            includeFixation: false,
            includeRecitation: false,
            includeListening: false,
            firstDayOfWeek,
            startDate: new Date(startDate).toISOString(),
          };
        } else if (selectedPresetId === "khatm_15_days") {
          planData = {
            ...sharedData,
            planType: "review",
            presetPlanId: "khatm_15_days",
            presetName: "خطة الختمة النصف شهرية (جزأين يومياً)",
            continuousReview: true,
            isSpecificReview: false,
            reviewRangeMode: "full",
            reviewAmountType: "juz",
            reviewJuzAmount: 2,
            startJuz: Number(presetStartJuz || 1),
            startPage: 1,
            endPage: 604,
            dailyAmount: DailyAmount.ONE_PAGE,
            includeFixation: false,
            includeRecitation: false,
            includeListening: false,
            firstDayOfWeek,
            startDate: new Date(startDate).toISOString(),
          };
        } else if (selectedPresetId === "khatm_30_days") {
          planData = {
            ...sharedData,
            planType: "review",
            presetPlanId: "khatm_30_days",
            presetName: "خطة الختمة الشهرية المستمرة (جزء يومياً)",
            continuousReview: true,
            isSpecificReview: false,
            reviewRangeMode: "full",
            reviewAmountType: "juz",
            reviewJuzAmount: 1,
            startJuz: Number(presetStartJuz || 1),
            startPage: 1,
            endPage: 604,
            dailyAmount: DailyAmount.ONE_PAGE,
            includeFixation: false,
            includeRecitation: false,
            includeListening: false,
            firstDayOfWeek,
            startDate: new Date(startDate).toISOString(),
          };
        } else if (selectedPresetId === "deep_hizb_5x") {
          planData = {
            ...sharedData,
            planType: "review",
            presetPlanId: "deep_hizb_5x",
            presetName: "خطة الحصون الخمسة للتثبيت العميق (حزب مكرر 5 مرات)",
            continuousReview: true,
            isSpecificReview: false,
            reviewRangeMode: "full",
            reviewAmountType: "juz",
            reviewJuzAmount: 0.5,
            startJuz: Number(presetStartJuz || 1),
            includeFixation: true,
            fixationRangeMode: "full",
            fixationAmountType: "hizb",
            fixationRepetitions: presetRepetitions || 5,
            fixationRepetitionMode: "entire_portion",
            fixationStartJuz: Number(presetStartJuz || 1),
            startPage: 1,
            endPage: 604,
            dailyAmount: DailyAmount.ONE_PAGE,
            includeRecitation: false,
            includeListening: false,
            firstDayOfWeek,
            startDate: new Date(startDate).toISOString(),
          };
        } else if (selectedPresetId === "deep_two_quarters_4x") {
          planData = {
            ...sharedData,
            planType: "review",
            presetPlanId: "deep_two_quarters_4x",
            presetName: "خطة تثبيت الربعين (نصف حزب مكرر 4 مرات)",
            continuousReview: true,
            isSpecificReview: false,
            reviewRangeMode: "full",
            reviewAmountType: "juz",
            reviewJuzAmount: 0.25,
            startJuz: Number(presetStartJuz || 1),
            includeFixation: true,
            fixationRangeMode: "full",
            fixationAmountType: "half_hizb",
            fixationRepetitions: presetRepetitions || 4,
            fixationRepetitionMode: "entire_portion",
            fixationStartJuz: Number(presetStartJuz || 1),
            startPage: 1,
            endPage: 604,
            dailyAmount: DailyAmount.ONE_PAGE,
            includeRecitation: false,
            includeListening: false,
            firstDayOfWeek,
            startDate: new Date(startDate).toISOString(),
          };
        } else if (selectedPresetId === "dual_review_fixation") {
          planData = {
            ...sharedData,
            planType: "review",
            presetPlanId: "dual_review_fixation",
            presetName: "خطة التثبيت المزدوج (3 أجزاء مراجعة + نصف جزء تثبيت)",
            continuousReview: true,
            isSpecificReview: false,
            reviewRangeMode: "full",
            reviewAmountType: "juz",
            reviewJuzAmount: 3,
            startJuz: Number(presetStartJuz || 1),
            includeFixation: true,
            fixationRangeMode: "full",
            fixationAmountType: "half_hizb",
            fixationRepetitions: 5,
            fixationRepetitionMode: "entire_portion",
            fixationStartJuz: Number(presetStartJuz || 1),
            startPage: 1,
            endPage: 604,
            dailyAmount: DailyAmount.ONE_PAGE,
            includeRecitation: false,
            includeListening: false,
            firstDayOfWeek,
            startDate: new Date(startDate).toISOString(),
          };
        } else if (selectedPresetId === "mufassal_fixation") {
          const mufassalPages: number[] = [];
          for (let p = 518; p <= 604; p++) mufassalPages.push(p);
          planData = {
            ...sharedData,
            planType: "review",
            presetPlanId: "mufassal_fixation",
            presetName: "خطة تثبيت حزب المفصل (الأجزاء الثلاثة الأخيرة)",
            continuousReview: true,
            isSpecificReview: true,
            reviewRangeMode: "specific",
            selectedReviewJuzs: [28, 29, 30],
            reviewPages: mufassalPages,
            startPage: 518,
            endPage: 604,
            reviewAmountType: "juz",
            reviewJuzAmount: 1,
            includeFixation: true,
            isSpecificFixation: true,
            fixationRangeMode: "specific",
            selectedFixationJuzs: [28, 29, 30],
            fixationPages: mufassalPages,
            fixationAmountType: "hizb",
            fixationRepetitions: presetRepetitions || 3,
            fixationRepetitionMode: "entire_portion",
            dailyAmount: DailyAmount.ONE_PAGE,
            includeRecitation: false,
            includeListening: false,
            firstDayOfWeek,
            startDate: new Date(startDate).toISOString(),
          };
        } else if (selectedPresetId === "shinqiti_fiftieth") {
          planData = {
            ...sharedData,
            planType: "review",
            presetPlanId: "shinqiti_fiftieth",
            presetName: "طريقة الشناقطة (الطريقة الخمسينية المباركة)",
            continuousReview: true,
            isSpecificReview: false,
            reviewRangeMode: "full",
            reviewAmountType: "pages",
            reviewPageAmount: 1,
            startJuz: Number(presetStartJuz || 1),
            startPage: 1,
            endPage: 604,
            dailyAmount: DailyAmount.ONE_PAGE,
            includeFixation: true,
            fixationRangeMode: "full",
            fixationAmountType: "page",
            fixationRepetitions: presetRepetitions || 50,
            fixationRepetitionMode: "entire_portion",
            fixationStartJuz: Number(presetStartJuz || 1),
            includeRecitation: false,
            includeListening: false,
            firstDayOfWeek,
            startDate: new Date(startDate).toISOString(),
          };
        } else if (selectedPresetId === "moroccan_hizb_ratib") {
          planData = {
            ...sharedData,
            planType: "review",
            presetPlanId: "moroccan_hizb_ratib",
            presetName: "منهج الحزب الراتب المغربي (راتب الصباح والمساء)",
            continuousReview: true,
            isSpecificReview: false,
            reviewRangeMode: "full",
            reviewAmountType: "juz",
            reviewJuzAmount: 1,
            startJuz: Number(presetStartJuz || 1),
            startPage: 1,
            endPage: 604,
            dailyAmount: DailyAmount.ONE_PAGE,
            includeFixation: false,
            includeRecitation: false,
            includeListening: false,
            firstDayOfWeek,
            startDate: new Date(startDate).toISOString(),
          };
        } else if (selectedPresetId === "ottoman_system") {
          planData = {
            ...sharedData,
            planType: "review",
            presetPlanId: "ottoman_system",
            presetName: "الطريقة التركية العثمانية (نظام القوس والتراكم)",
            continuousReview: true,
            isSpecificReview: false,
            reviewRangeMode: "full",
            reviewAmountType: "pages",
            reviewPageAmount: 50,
            startJuz: Number(presetStartJuz || 1),
            startPage: 1,
            endPage: 604,
            dailyAmount: DailyAmount.ONE_PAGE,
            includeFixation: false,
            includeRecitation: false,
            includeListening: false,
            firstDayOfWeek,
            startDate: new Date(startDate).toISOString(),
          };
        } else if (selectedPresetId === "king_fahd_majlis") {
          planData = {
            ...sharedData,
            planType: "review",
            presetPlanId: "king_fahd_majlis",
            presetName: "طريقة مجمع الملك فهد والجمعيات (القريب والبعيد)",
            continuousReview: true,
            isSpecificReview: false,
            reviewRangeMode: "full",
            reviewAmountType: "juz",
            reviewJuzAmount: 2,
            startJuz: Number(presetStartJuz || 1),
            includeFixation: true,
            fixationRangeMode: "full",
            fixationAmountType: "hizb",
            fixationRepetitions: 3,
            fixationRepetitionMode: "entire_portion",
            fixationStartJuz: Number(presetStartJuz || 1),
            startPage: 1,
            endPage: 604,
            dailyAmount: DailyAmount.ONE_PAGE,
            includeRecitation: false,
            includeListening: false,
            firstDayOfWeek,
            startDate: new Date(startDate).toISOString(),
          };
        } else if (selectedPresetId === "khatm_14_days") {
          planData = {
            ...sharedData,
            planType: "review",
            presetPlanId: "khatm_14_days",
            presetName: "خطة الختمة نصف الشهرية الدقيقة (كل 14 يوماً)",
            continuousReview: true,
            isSpecificReview: false,
            reviewRangeMode: "full",
            reviewAmountType: "pages",
            reviewPageAmount: 43,
            startJuz: Number(presetStartJuz || 1),
            startPage: 1,
            endPage: 604,
            dailyAmount: DailyAmount.ONE_PAGE,
            includeFixation: false,
            includeRecitation: false,
            includeListening: false,
            firstDayOfWeek,
            startDate: new Date(startDate).toISOString(),
          };
        } else if (selectedPresetId === "khatm_40_days") {
          planData = {
            ...sharedData,
            planType: "review",
            presetPlanId: "khatm_40_days",
            presetName: "خطة الختمة الهادئة المتأنية (كل 40 يوماً - 15 صفحة)",
            continuousReview: true,
            isSpecificReview: false,
            reviewRangeMode: "full",
            reviewAmountType: "pages",
            reviewPageAmount: 15,
            startJuz: Number(presetStartJuz || 1),
            startPage: 1,
            endPage: 604,
            dailyAmount: DailyAmount.ONE_PAGE,
            includeFixation: false,
            includeRecitation: false,
            includeListening: false,
            firstDayOfWeek,
            startDate: new Date(startDate).toISOString(),
          };
        } else {
          // fallback
          planData = {
            ...sharedData,
            planType: "review",
            startPage: 1,
            endPage: 604,
            dailyAmount: DailyAmount.ONE_PAGE,
            startDate: new Date(startDate).toISOString(),
            firstDayOfWeek,
          };
        }
      } else {
        const isFami = false;
        const isSpec = reviewRangeMode !== "full";
        const reviewPagesList = isSpec ? getCombinedReviewPages() : [];
        const minPage = reviewPagesList.length > 0 ? Math.min(...reviewPagesList) : 2;
        const maxPage = reviewPagesList.length > 0 ? Math.max(...reviewPagesList) : 604;

        planData = {
          ...sharedData,
          planType: "review",
          isFamiBiShawq: false,
          isSpecificReview: isSpec,
          reviewRangeMode,
          reviewStartPage:
            reviewRangeMode === "custom_pages"
              ? Number(reviewStartPage)
              : undefined,
          reviewEndPage:
            reviewRangeMode === "custom_pages"
              ? Number(reviewEndPage)
              : undefined,
          selectedReviewJuzs:
            reviewRangeMode === "specific" ? selectedReviewJuzs : undefined,
          selectedReviewSurahs:
            reviewRangeMode === "specific" ? selectedReviewSurahs : undefined,
          reviewPages: isSpec ? reviewPagesList : undefined,
          isSpecificFixation: fixationRangeMode !== "full",
          fixationRangeMode,
          fixationStartPage:
            fixationRangeMode === "custom_pages"
              ? Number(fixationStartPage)
              : undefined,
          fixationEndPage:
            fixationRangeMode === "custom_pages"
              ? Number(fixationEndPage)
              : undefined,
          selectedFixationJuzs:
            fixationRangeMode === "specific" ? selectedFixationJuzs : undefined,
          selectedFixationSurahs:
            fixationRangeMode === "specific" ? selectedFixationSurahs : undefined,
          fixationStartJuz:
            fixationRangeMode !== "custom_pages" ? Number(fixationStartJuz) : undefined,
          fixationPages:
            fixationRangeMode !== "full" ? getCombinedFixationPages() : undefined,
          startPage: minPage,
          endPage: maxPage,
          dailyAmount: DailyAmount.ONE_PAGE, // Not strictly used for review logic, but required by type
          reviewJuzAmount:
            reviewAmountType === "juz" ? reviewJuzAmount : undefined,
          reviewAmountType,
          reviewQuarterHizbAmount:
            reviewAmountType === "quarter_hizb"
              ? Math.max(1, Number(reviewQuarterHizbAmount) || 1)
              : undefined,
          reviewPageAmount:
            reviewAmountType === "pages" ? Number(reviewPageAmount) : undefined,
          startJuz: reviewRangeMode === "full" ? Number(reviewStartJuz) : undefined,
          reviewTracks: [
            {
              id: 'main',
              reviewRangeMode,
              reviewStartPage: reviewRangeMode === "custom_pages" ? Number(reviewStartPage) : undefined,
              reviewEndPage: reviewRangeMode === "custom_pages" ? Number(reviewEndPage) : undefined,
              selectedReviewJuzs: reviewRangeMode === "specific" ? selectedReviewJuzs : undefined,
              selectedReviewSurahs: reviewRangeMode === "specific" ? selectedReviewSurahs : undefined,
              reviewPages: isSpec ? reviewPagesList : undefined,
              reviewAmountType,
              reviewJuzAmount,
              reviewQuarterHizbAmount:
                reviewAmountType === "quarter_hizb"
                  ? Math.max(1, Number(reviewQuarterHizbAmount) || 1)
                  : undefined,
              reviewPageAmount,
              startJuz: reviewRangeMode === "full" ? Number(reviewStartJuz) : undefined,
            },
            ...reviewTracks.map(t => {
              const trackIsSpec = t.reviewRangeMode !== "full";
              const trackPagesList = trackIsSpec ? getCombinedPagesForTrack(t) : [];
              return {
                ...t,
                reviewPages: trackIsSpec ? trackPagesList : undefined,
                selectedReviewJuzs: t.reviewRangeMode === "specific" ? t.selectedReviewJuzs : undefined,
                selectedReviewSurahs: t.reviewRangeMode === "specific" ? t.selectedReviewSurahs : undefined,
                reviewStartPage: t.reviewRangeMode === "custom_pages" ? Number(t.reviewStartPage) : undefined,
                reviewEndPage: t.reviewRangeMode === "custom_pages" ? Number(t.reviewEndPage) : undefined,
                startJuz: t.reviewRangeMode === "full" ? Number(t.startJuz || 1) : undefined,
              };
            })
          ],
          fixationAmountType,
          fixationCustomPages:
            fixationAmountType === "custom_pages"
              ? Math.max(1, Number(fixationCustomPages) || 3)
              : undefined,
          fixationRepetitions,
          fixationRepetitionMode,
          includeFixation,
          includeRecitation,
          includeListening,
          firstDayOfWeek,
          startDate: new Date(startDate).toISOString(),
        };
      }
    }

    try {
      if (isEditMode && id) {
        await savePlan(
          {
            ...planData,
            updatedAt: new Date().toISOString(),
            status: (planData as any).status || "active", // retain status or default
            createdAt: (planData as any).createdAt || new Date().toISOString(),
          },
          Number(id),
        );
      } else {
        await savePlan({
          ...planData,
          status: "active",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }
      navigate("/tasks");
    } catch (e: any) {
      console.error("Failed to save plan:", e);
      let errorMsg =
        "فشلت عملية حفظ الخطة ومزامنتها سحابياً. يرجى التحقق من اتصالك بالإنترنت والتحقق من حسابك.";
      if (e instanceof Error && e.message) {
        try {
          const parsed = JSON.parse(e.message);
          if (parsed.error) {
            errorMsg = `فشلت المزامنة: ${parsed.error}`;
          }
        } catch (_) {
          if (
            e.message.includes("permission") ||
            e.message.includes("insufficient")
          ) {
            errorMsg =
              "فشلت المزامنة بسبب صلاحيات الوصول. يرجى التأكد من تسجيل الدخول بشكل صحيح.";
          }
        }
      }
      setSaveError(errorMsg);
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-24">
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          className="p-2 hover:bg-gray-100 dark:hover:bg-white/5 rounded-full transition-colors"
        >
          <ChevronRight className="w-6 h-6 dark:text-white" />
        </button>
        <h2 className="text-2xl font-bold dark:text-white">
          {isEditMode ? "تعديل الخطة الحالية" : "إنشاء خطة جديدة"}
        </h2>
      </div>

      <div className="space-y-6">
        {/* الخطوة الأولى: نوع ومسار الخطة */}
        <div className="bg-white dark:bg-emerald-950/10 p-5 sm:p-6 rounded-[24px] border border-emerald-500/20 border-r-4 border-r-emerald-500 shadow-sm space-y-4 transition-colors">
          <div className="flex items-center gap-3 border-b border-emerald-500/10 pb-3">
            <span className="w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center font-bold text-sm">
              ١
            </span>
            <h3 className="font-extrabold text-[#1A2E1A] dark:text-emerald-400 text-base">
              نوع أو مسار الخطة الرئيسي
            </h3>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-bold text-gray-700 dark:text-gray-300 block">
              اسم الخطة (اختياري)
            </label>
            <input
              type="text"
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              placeholder="مثال: خطة المراجعة، خطة الطالب أحمد..."
              className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm focus:ring-2 focus:ring-[#D4AF37]"
            />
          </div>

          <div className="flex p-1 bg-gray-100 dark:bg-black/30 rounded-2xl">
            <button
              onClick={() => setMainPlanType("memorization")}
              type="button"
              className={`flex-1 py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all ${
                mainPlanType === "memorization"
                  ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                  : "text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
              }`}
            >
              <Book className="w-4 h-4" />
              <span>خطة حفظ</span>
            </button>
            <button
              onClick={() => {
                setMainPlanType("review");
                setReviewTab("custom");
                setReviewPlanMode("custom");
              }}
              type="button"
              className={`flex-1 py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all ${
                mainPlanType === "review"
                  ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                  : "text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
              }`}
            >
              <Repeat className="w-4 h-4" />
              <span>خطة مراجعة وتثبيت</span>
            </button>
          </div>
        </div>

        {mainPlanType === "memorization" ? (
          <>
            {/* الخطوة الثانية: تفاصيل الخطة ونطاق الحفظ لخطط الحفظ */}
            <div className="bg-white dark:bg-amber-950/10 p-5 sm:p-6 rounded-[24px] border border-amber-500/20 border-r-4 border-r-amber-500 shadow-sm space-y-5 transition-colors">
              <div className="flex items-center gap-3 border-b border-amber-500/10 pb-3">
                <span className="w-8 h-8 rounded-full bg-amber-500 text-black flex items-center justify-center font-bold text-sm">
                  ٢
                </span>
                <h3 className="font-extrabold text-[#1A2E1A] dark:text-amber-400 text-base">
                  تفاصيل الخطة ونطاق المحفوظ
                </h3>
              </div>

              {/* Plan Type Tabs */}
              <div className="flex p-1 bg-gray-50 dark:bg-black/20 rounded-2xl gap-1 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setPlanType("seven_castles")}
                  className={`flex-1 py-3 px-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 transition-all min-w-[max-content] ${
                    planType === "seven_castles"
                      ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                      : "text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">القلاع السبع</span>
                  <span className="sm:hidden">القلاع</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPlanType("juz")}
                  className={`flex-1 py-3 px-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 transition-all min-w-[max-content] ${
                    planType === "juz"
                      ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                      : "text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                  }`}
                >
                  <Book className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">خطة أجزاء</span>
                  <span className="sm:hidden">أجزاء</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPlanType("flexible")}
                  className={`flex-1 py-3 px-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 transition-all min-w-[max-content] ${
                    planType === "flexible"
                      ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                      : "text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                  }`}
                >
                  <CalendarIcon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">خطة مرنة</span>
                  <span className="sm:hidden">مرنة</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPlanType("global_preset");
                    const found = GLOBAL_MEMORIZATION_PRESETS.find(p => p.id === selectedGlobalPresetId) || GLOBAL_MEMORIZATION_PRESETS[0];
                    if (!planName || planName === "خطة حفظ" || planName.startsWith("خطة حفظ") || GLOBAL_MEMORIZATION_PRESETS.some(p => p.title === planName)) {
                      setPlanName(found.title);
                    }
                  }}
                  className={`flex-1 py-3 px-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 transition-all min-w-[max-content] ${
                    planType === "global_preset"
                      ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                      : "text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">خطط جاهزة عالمية</span>
                  <span className="sm:hidden">جاهزة عالمية</span>
                </button>
              </div>

              {planType !== "global_preset" ? (
                <>
                  {/* Seven Castles Plan Selection Mode */}
              {planType === "seven_castles" && dailyAmount !== DailyAmount.JUZ_PER_PLAN && (
                <div className="space-y-3 p-4 bg-gray-50 dark:bg-white/5 rounded-2xl border border-gray-100 dark:border-white/5">
                  <label className="text-sm font-bold block dark:text-white">
                    طريقة تحديد بداية الخطة
                  </label>
                  <div className="flex bg-white dark:bg-[#1A1A1A] p-1 rounded-xl border border-gray-100 dark:border-white/5">
                    <button
                      type="button"
                      onClick={() => setSevenCastlesStartMode("juz")}
                      className={`flex-1 px-3 py-2 rounded-lg text-xs font-bold transition-all ${
                        sevenCastlesStartMode === "juz"
                          ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                          : "text-gray-400 hover:text-gray-500"
                      }`}
                    >
                      بالأجزاء (جزء البدء)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSevenCastlesStartMode("page")}
                      className={`flex-1 px-3 py-2 rounded-lg text-xs font-bold transition-all ${
                        sevenCastlesStartMode === "page"
                          ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                          : "text-gray-400 hover:text-gray-500"
                      }`}
                    >
                      بالصفحات (صفحة البدء)
                    </button>
                  </div>
                </div>
              )}

              {/* Flexible Plan Selection Mode */}
              {planType === "flexible" && (
                <div className="space-y-3 p-4 bg-gray-50 dark:bg-white/5 rounded-2xl border border-gray-100 dark:border-white/5">
                  <label className="text-sm font-bold block dark:text-white">
                    طريقة تحديد المحفوظ الجديد
                  </label>
                  <div className="flex bg-white dark:bg-[#1A1A1A] p-1 rounded-xl border border-gray-100 dark:border-white/5">
                    <button
                      type="button"
                      onClick={() => setFlexibleStartMode("page")}
                      className={`flex-1 px-3 py-2 rounded-lg text-xs font-bold transition-all ${
                        flexibleStartMode === "page"
                          ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                          : "text-gray-400 hover:text-gray-500"
                      }`}
                    >
                      بالصفحات
                    </button>
                    <button
                      type="button"
                      onClick={() => setFlexibleStartMode("juz")}
                      className={`flex-1 px-3 py-2 rounded-lg text-xs font-bold transition-all ${
                        flexibleStartMode === "juz"
                          ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                          : "text-gray-400 hover:text-gray-500"
                      }`}
                    >
                      بالأجزاء
                    </button>
                    <button
                      type="button"
                      onClick={() => setFlexibleStartMode("surah")}
                      className={`flex-1 px-3 py-2 rounded-lg text-xs font-bold transition-all ${
                        flexibleStartMode === "surah"
                          ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                          : "text-gray-400 hover:text-gray-500"
                      }`}
                    >
                      بالسور
                    </button>
                  </div>
                </div>
              )}

              {/* Juz Plan Selection Mode */}
              {planType === "juz" && (
                <div className="space-y-3 p-4 bg-gray-50 dark:bg-white/5 rounded-2xl border border-gray-100 dark:border-white/5">
                  <label className="text-sm font-bold block dark:text-white">
                    طريقة تحديد المحفوظ الجديد
                  </label>
                  <div className="flex bg-white dark:bg-[#1A1A1A] p-1 rounded-xl border border-gray-100 dark:border-white/5">
                    <button
                      type="button"
                      onClick={() => setJuzPlanStartMode("page")}
                      className={`flex-1 px-3 py-2 rounded-lg text-xs font-bold transition-all ${
                        juzPlanStartMode === "page"
                          ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                          : "text-gray-400 hover:text-gray-500"
                      }`}
                    >
                      بالصفحات
                    </button>
                    <button
                      type="button"
                      onClick={() => setJuzPlanStartMode("juz")}
                      className={`flex-1 px-3 py-2 rounded-lg text-xs font-bold transition-all ${
                        juzPlanStartMode === "juz"
                          ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                          : "text-gray-400 hover:text-gray-500"
                      }`}
                    >
                      بالأجزاء
                    </button>
                    <button
                      type="button"
                      onClick={() => setJuzPlanStartMode("surah")}
                      className={`flex-1 px-3 py-2 rounded-lg text-xs font-bold transition-all ${
                        juzPlanStartMode === "surah"
                          ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                          : "text-gray-400 hover:text-gray-500"
                      }`}
                    >
                      بالسور
                    </button>
                  </div>
                </div>
              )}

              {/* Selection (For Juz) */}
              {((planType === "juz" && juzPlanStartMode === "juz") ||
                (planType === "seven_castles" &&
                  (sevenCastlesStartMode === "juz" || dailyAmount === DailyAmount.JUZ_PER_PLAN)) ||
                (planType === "flexible" && flexibleStartMode === "juz")) && (
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <label className="text-sm font-bold block dark:text-white">
                      {planType === "seven_castles" && dailyAmount === DailyAmount.JUZ_PER_PLAN
                        ? "اختر الجزء المراد حفظه (متاح للأجزاء الثلاثة الأخيرة فقط)"
                        : planType === "seven_castles"
                          ? "اختر جزء البدء"
                          : "اختر الأجزاء للحفظ (يمكن تحديد أكثر من جزء):"}
                    </label>
                    {planType !== "seven_castles" && selectedJuzsToMemorize.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedJuzsToMemorize([])}
                        className="text-red-500 hover:underline text-[10px]"
                      >
                        مسح التحديد
                      </button>
                    )}
                  </div>

                  {planType === "seven_castles" && dailyAmount === DailyAmount.JUZ_PER_PLAN ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {[
                          { num: 28, title: "الجزء ٢٨ (قد سمع)", sub: "٩ سور • ٩ أسابيع (٦ قلاع)" },
                          { num: 29, title: "الجزء ٢٩ (تبارك)", sub: "١١ سورة • ١١ أسبوعاً (٧ قلاع)" },
                          { num: 30, title: "الجزء ٣٠ (عمّ)", sub: "٣٧ سورة • ٩ أسابيع (٦ قلاع)" },
                        ].map((item) => {
                          const isSelected = juz === item.num;
                          return (
                            <button
                              type="button"
                              key={item.num}
                              onClick={() => setJuz(item.num)}
                              className={`p-3 rounded-2xl text-right transition-all border flex flex-col gap-1 ${
                                isSelected
                                  ? "bg-[#1A2E1A] dark:bg-[#D4AF37] border-transparent text-white dark:text-[#1A1A1A] shadow-md"
                                  : "bg-gray-50 dark:bg-white/5 border-gray-100 dark:border-white/10 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/10"
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-xs sm:text-sm font-extrabold">{item.title}</span>
                                {isSelected && <Check className="w-4 h-4 shrink-0" />}
                              </div>
                              <span
                                className={`text-[10px] font-medium ${
                                  isSelected
                                    ? "text-emerald-200 dark:text-[#1A2E1A]/80"
                                    : "text-gray-400 dark:text-gray-500"
                                }`}
                              >
                                {item.sub}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Live Castle Distribution Preview */}
                      {(() => {
                        const activeJuz = juz >= 28 && juz <= 30 ? juz : 29;
                        const previewCastles = getSevenCastlesPortionsTable({
                          juzNumber: activeJuz,
                          startPage: isSevenCastlesDescending
                            ? JUZ_PAGES[activeJuz].end
                            : JUZ_PAGES[activeJuz].start,
                          endPage: isSevenCastlesDescending
                            ? JUZ_PAGES[activeJuz].start
                            : JUZ_PAGES[activeJuz].end,
                          dailyAmount: DailyAmount.JUZ_PER_PLAN,
                          isSevenCastles: true,
                          isSevenCastlesDescending,
                          startDate: startDate || new Date().toISOString(),
                          status: "active",
                          createdAt: "",
                          updatedAt: "",
                        });
                        return (
                          <div className="p-3.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-800/30 space-y-2">
                            <div className="flex items-center justify-between text-xs font-extrabold text-emerald-900 dark:text-emerald-300">
                              <span>توزيع السور على القلاع ({isSevenCastlesDescending ? "تنازلياً" : "تصاعدياً"}):</span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-emerald-600/10 text-emerald-700 dark:text-emerald-300">
                                4 أيام حفظ أسبوعياً • 6 أيام لكل قلعة
                              </span>
                            </div>
                            <div className="grid grid-cols-1 gap-1.5 max-h-52 overflow-y-auto pr-1">
                              {previewCastles.map((c) => (
                                <div
                                  key={c.castleIndex}
                                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 p-2 rounded-xl bg-white/80 dark:bg-black/25 border border-emerald-100 dark:border-white/5 text-[11px]"
                                >
                                  <span className="font-extrabold text-[#1A2E1A] dark:text-[#D4AF37] shrink-0">
                                    • {c.castleName}:
                                  </span>
                                  <span className="text-gray-600 dark:text-gray-300 font-medium sm:text-left">
                                    {c.castleSummary}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  ) : (
                    <div className="grid grid-cols-5 gap-2">
                      {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => {
                        const isSelected =
                          planType === "seven_castles"
                            ? juz === n
                            : selectedJuzsToMemorize.includes(n);
                        return (
                          <button
                            type="button"
                            key={n}
                            onClick={() => {
                              if (planType === "seven_castles") {
                                setJuz(n);
                              } else {
                                toggleJuzToMemorize(n);
                              }
                            }}
                            className={`py-2 rounded-xl text-sm font-bold transition-all ${
                              isSelected
                                ? "bg-[#1A2E1A] dark:bg-[#D4AF37] text-white dark:text-[#1A1A1A]"
                                : "bg-gray-50 dark:bg-white/5 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"
                            }`}
                          >
                            {n}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Selection (For Surah - Placeholder in Flexible Mode) */}
              {planType === "flexible" && flexibleStartMode === "surah" && (
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <label className="text-sm font-bold block dark:text-white">
                      اختر السور
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <p className="text-gray-400">
                      تحديد السور يحتاج قائمة كاملة. حالياً يقتصر على الصفحات في
                      الخطة المرنة.
                    </p>
                  </div>
                </div>
              )}

              {/* Selection (For Surah - General Plan / Juz Plan) */}
              {planType === "juz" && juzPlanStartMode === "surah" && (
                <div className="space-y-3 p-4 bg-gray-50 dark:bg-white/5 rounded-2xl border border-gray-100 dark:border-white/5">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-gray-500 dark:text-gray-400">
                      اختر السور للحفظ المنهجي ({selectedJuzSurahs.length})
                    </span>
                    {selectedJuzSurahs.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedJuzSurahs([])}
                        className="text-red-500 hover:underline text-[10px]"
                      >
                        مسح التحديد
                      </button>
                    )}
                  </div>

                  {/* Search box */}
                  <div className="relative">
                    <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                      type="text"
                      placeholder="ابحث عن سورة..."
                      value={juzSurahSearch}
                      onChange={(e) => setJuzSurahSearch(e.target.value)}
                      className="w-full bg-white dark:bg-black/20 dark:text-white border-none rounded-xl pr-9 pl-4 py-2 text-xs focus:ring-1 focus:ring-[#D4AF37] transition-all"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 max-h-48 overflow-y-auto pr-1 mt-2">
                    {SURAH_METADATAList.filter((s) =>
                      s.name.includes(juzSurahSearch),
                    ).map((s) => {
                      const isSelected = selectedJuzSurahs.includes(s.name);
                      return (
                        <button
                          key={s.name}
                          type="button"
                          onClick={() => {
                            setSelectedJuzSurahs((prev) =>
                              prev.includes(s.name)
                                ? prev.filter((x) => x !== s.name)
                                : [...prev, s.name],
                            );
                          }}
                          className={`py-2 px-1 rounded-xl text-[10px] sm:text-xs font-bold transition-all text-center flex items-center justify-center gap-1 border ${
                            isSelected
                              ? "bg-[#1A2E1A] dark:bg-[#D4AF37] border-transparent text-white dark:text-[#1A1A1A] shadow-sm"
                              : "bg-white dark:bg-white/5 border-transparent text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"
                          }`}
                        >
                          {isSelected && (
                            <Check className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span className="truncate">{s.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Page Range Input */}
              {((planType === "juz" && juzPlanStartMode === "page") ||
                (planType === "seven_castles" && dailyAmount !== DailyAmount.JUZ_PER_PLAN) ||
                (planType === "flexible" && flexibleStartMode === "page")) && (
                <div
                  className={
                    planType === "seven_castles"
                      ? "grid grid-cols-1 gap-4"
                      : "grid grid-cols-2 gap-4"
                  }
                >
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-gray-400 dark:text-gray-500">
                      {planType === "seven_castles" &&
                      sevenCastlesStartMode === "juz"
                        ? "من صفحة (تلقائي من الجزء)"
                        : "من صفحة"}
                    </label>
                    <input
                      type="number"
                      onFocus={(e) => e.target.select()}
                      value={startPage}
                      min={1}
                      max={604}
                      disabled={
                        planType === "seven_castles" &&
                        sevenCastlesStartMode === "juz"
                      }
                      onChange={(e) => {
                        const val = Math.min(
                          604,
                          Math.max(1, parseInt(e.target.value) || 1),
                        );
                        setStartPage(val);
                      }}
                      className={`w-full bg-gray-50 dark:bg-white/5 dark:text-white border-none rounded-2xl px-4 py-4 text-sm focus:ring-2 focus:ring-[#D4AF37] transition-all ${
                        planType === "seven_castles" &&
                        sevenCastlesStartMode === "juz"
                          ? "opacity-65 cursor-not-allowed"
                          : ""
                      }`}
                    />
                  </div>
                  {planType !== "seven_castles" && (
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-gray-400 dark:text-gray-500">
                        إلى صفحة
                      </label>
                      <input
                        type="number"
                        onFocus={(e) => e.target.select()}
                        value={endPage}
                        min={1}
                        max={604}
                        onChange={(e) =>
                          setEndPage(
                            Math.min(
                              604,
                              Math.max(1, parseInt(e.target.value) || 1),
                            ),
                          )
                        }
                        className="w-full bg-gray-50 dark:bg-white/5 dark:text-white border-none rounded-2xl px-4 py-4 text-sm focus:ring-2 focus:ring-[#D4AF37] transition-all"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Optional Exact Starting Surah + Ayah */}
              {dailyAmount !== DailyAmount.JUZ_PER_PLAN &&
                (planType === "seven_castles" || planType === "memorization" || planType === "flexible" || planType === "juz") && (
                  <div className="p-3.5 bg-gray-50/80 dark:bg-white/[0.03] rounded-2xl border border-gray-100 dark:border-white/10 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-bold block dark:text-white">
                          تحديد آية البدء بدقة (اختياري)
                        </span>
                        <span className="text-[10px] text-gray-400 dark:text-gray-500 block">
                          للبدء من سورة وآية محددة (مفيد عند وجود حفظ سابق في منتصف صفحة مشتركة)
                        </span>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          className="sr-only peer"
                          checked={useExactStartAyah}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setUseExactStartAyah(checked);
                            if (checked && startSurah) {
                              if (planType === "seven_castles") {
                                setSevenCastlesStartMode("page");
                              }
                              setStartPage(getPageForVerse(startSurah, startAyah));
                            }
                          }}
                        />
                        <div className="w-10 h-5 bg-gray-200 dark:bg-white/10 rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600 dark:peer-checked:bg-emerald-500"></div>
                      </label>
                    </div>

                    {useExactStartAyah && (() => {
                      const activeMeta = SURAH_METADATAList.find((s) => s.name === startSurah) || SURAH_METADATAList[0];
                      const maxAyah = activeMeta.endVerse;
                      const computedPage = getPageForVerse(activeMeta.name, startAyah);
                      return (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                          <div className="sm:col-span-2 space-y-1">
                            <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400">
                              سورة البدء
                            </label>
                            <select
                              value={activeMeta.name}
                              onChange={(e) => {
                                const nextSurah = e.target.value;
                                setStartSurah(nextSurah);
                                setStartAyah(1);
                                if (planType === "seven_castles") setSevenCastlesStartMode("page");
                                setStartPage(getPageForVerse(nextSurah, 1));
                              }}
                              className="w-full bg-white dark:bg-[#1A1A1A] dark:text-white border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-emerald-500 outline-none"
                            >
                              {SURAH_METADATAList.map((s) => (
                                <option key={s.name} value={s.name}>
                                  سورة {s.name} ({s.endVerse} آية)
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400">
                              من الآية (ص {computedPage})
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={maxAyah}
                              value={startAyah}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => {
                                const val = Math.min(maxAyah, Math.max(1, parseInt(e.target.value) || 1));
                                setStartAyah(val);
                                if (planType === "seven_castles") setSevenCastlesStartMode("page");
                                setStartPage(getPageForVerse(activeMeta.name, val));
                              }}
                              className="w-full bg-white dark:bg-[#1A1A1A] dark:text-white border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-emerald-500 outline-none"
                            />
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}

              {/* Direction Toggle (Seven Castles & Juz Plan) */}
              {(planType === "seven_castles" || planType === "juz") && (
                <div className="space-y-3 p-4 bg-gray-50 dark:bg-white/5 rounded-2xl">
                  <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3">
                    <div>
                      <span className="text-sm font-bold block dark:text-white">
                        اتجاه كتابة الخطة
                      </span>
                      <span className="text-[10px] text-gray-400 dark:text-gray-500 block">
                        {planType === "juz"
                          ? "تنازلي حسب ترتيب السور (مع حفظ كل سورة من بدايتها إلى نهايتها)"
                          : "تنازلي حسب ترتيب السور من بداية كل سورة إلى نهايتها"}
                      </span>
                    </div>
                    <div className="flex bg-white dark:bg-[#1A1A1A] p-1 rounded-xl border border-gray-100 dark:border-white/5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsSevenCastlesDescending(false);
                          if (planType === "juz") {
                            if (juzPlanStartMode === "juz" && selectedJuzsToMemorize.length > 0) {
                              const sorted = [...selectedJuzsToMemorize].sort((a, b) => a - b);
                              const firstJuz = sorted[0];
                              const lastJuz = sorted[sorted.length - 1];
                              if (JUZ_PAGES[firstJuz] && JUZ_PAGES[lastJuz]) {
                                setStartPage(JUZ_PAGES[firstJuz].start);
                                setEndPage(JUZ_PAGES[lastJuz].end);
                              }
                            } else if (juzPlanStartMode === "page") {
                              if (startPage > endPage) {
                                const s = startPage;
                                setStartPage(endPage);
                                setEndPage(s);
                              }
                            }
                          }
                        }}
                        className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          !isSevenCastlesDescending
                            ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                            : "text-gray-400 hover:text-gray-500"
                        }`}
                      >
                        تصاعدي (من البداية للنهاية)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsSevenCastlesDescending(true);
                          if (planType === "juz") {
                            if (juzPlanStartMode === "juz" && selectedJuzsToMemorize.length > 0) {
                              const sorted = [...selectedJuzsToMemorize].sort((a, b) => a - b);
                              const firstJuz = sorted[0];
                              const lastJuz = sorted[sorted.length - 1];
                              if (JUZ_PAGES[firstJuz] && JUZ_PAGES[lastJuz]) {
                                setStartPage(JUZ_PAGES[lastJuz].end);
                                setEndPage(JUZ_PAGES[firstJuz].start);
                              }
                            } else if (juzPlanStartMode === "page") {
                              if (startPage < endPage) {
                                const s = startPage;
                                setStartPage(endPage);
                                setEndPage(s);
                              }
                            }
                          }
                        }}
                        className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          isSevenCastlesDescending
                            ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                            : "text-gray-400 hover:text-gray-500"
                        }`}
                      >
                        {planType === "juz"
                          ? "تنازلي (من نهاية الجزء إلى بدايته)"
                          : "تنازلي (من نهاية المصحف)"}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Daily Amount */}
              <div className="space-y-3">
                <label className="text-sm font-bold block dark:text-white">
                  مقدار الحفظ اليومي
                </label>
                <div className="relative">
                  {(() => {
                    const baseOptions = [
                      ...(planType === "seven_castles"
                        ? [
                            {
                              id: DailyAmount.JUZ_PER_PLAN,
                              label: "جزء لكل خطة (مقسم بالسور - للأجزاء ٢٨، ٢٩، ٣٠)",
                              desc:
                                juz === 28
                                  ? "يتم حفظ سورة كاملة كل أسبوع (٤ أيام حفظ) عبر ٦ قلاع خلال ٩ أسابيع"
                                  : juz === 30
                                    ? "يتم تقسيم سور جزء عمّ على ٤ أيام حفظ أسبوعياً عبر ٧ قلاع خلال ١١ أسبوعاً"
                                    : "يتم حفظ سورة كاملة كل أسبوع (٤ أيام حفظ) عبر ٧ قلاع خلال ١١ أسبوعاً",
                            },
                          ]
                        : []),
                      {
                        id: DailyAmount.QUARTER_PAGE,
                        label: "ربع صفحة",
                        desc:
                          planType === "seven_castles"
                            ? "يستغرق الجزء حوالي 20 أسبوعاً"
                            : "يستغرق الجزء حوالي 16 أسبوعاً",
                      },
                      {
                        id: DailyAmount.HALF_PAGE,
                        label: "نصف صفحة",
                        desc:
                          planType === "seven_castles"
                            ? "يستغرق الجزء حوالي 10 أسابيع"
                            : "يستغرق الجزء حوالي 8 أسابيع",
                      },
                      {
                        id: DailyAmount.ONE_PAGE,
                        label: "صفحة واحدة",
                        desc:
                          planType === "seven_castles"
                            ? "يستغرق الجزء حوالي 5 أسابيع"
                            : "يستغرق الجزء حوالي 4 أسابيع",
                      },
                      {
                        id: DailyAmount.TWO_PAGES,
                        label: "صفحتان",
                        desc:
                          planType === "seven_castles"
                            ? "يستغرق الجزء حوالي 3 أسابيع"
                            : "يستغرق الجزء أسبوعين",
                      },
                      {
                        id: DailyAmount.QUARTER_HIZB,
                        label: "ربع حزب",
                        desc:
                          planType === "seven_castles"
                            ? "يستغرق الجزء حوالي أسبوعين ونصف"
                            : "يستغرق الجزء حوالي أسبوع ونصف",
                      },
                      {
                        id: DailyAmount.THREE_PAGES,
                        label: "3 صفحات",
                        desc:
                          planType === "seven_castles"
                            ? "يستغرق الجزء حوالي أسبوعين"
                            : "يستغرق الجزء حوالي أسبوع وثلث",
                      },
                      {
                        id: DailyAmount.FOUR_PAGES,
                        label: "4 صفحات",
                        desc:
                          planType === "seven_castles"
                            ? "يستغرق الجزء حوالي أسبوع وربع"
                            : "يستغرق الجزء أسبوعاً واحداً",
                      },
                      {
                        id: DailyAmount.FIVE_PAGES,
                        label: "5 صفحات",
                        desc:
                          planType === "seven_castles"
                            ? "يستغرق الجزء أسبوعاً واحداً"
                            : "يستغرق الجزء 4 أيام حفظ (أقل من أسبوع)",
                      },
                    ];
                    const selected = baseOptions.find(o => o.id === dailyAmount);
                    return (
                      <>
                        <select
                          value={dailyAmount}
                          onChange={(e) => {
                            const val = e.target.value as DailyAmount;
                            setDailyAmount(val);
                            if (val === DailyAmount.JUZ_PER_PLAN) {
                              setSevenCastlesStartMode("juz");
                              if (juz < 28 || juz > 30) {
                                setJuz(29);
                              }
                            }
                          }}
                          className="w-full py-2.5 px-3.5 bg-gray-50 dark:bg-[#1A1A1A] border border-amber-500/25 dark:border-white/10 rounded-xl text-xs font-extrabold text-[#1A2E1A] dark:text-[#D4AF37] cursor-pointer focus:ring-2 focus:ring-[#D4AF37]/50 hover:border-amber-500/40 outline-none transition-all shadow-sm"
                        >
                          {baseOptions.map((option) => (
                            <option key={option.id} value={option.id} className="dark:bg-[#1C1C1E] font-medium text-xs sm:text-sm">
                              {option.label}
                            </option>
                          ))}
                        </select>
                        {selected && (
                          <div className="mt-1.5 text-xs text-gray-500 dark:text-gray-400 font-medium px-1">
                            {selected.desc}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>

              {/* Info Box (Collapsible) */}
              <div className="bg-blue-50/40 dark:bg-blue-900/10 rounded-2xl border border-blue-100 dark:border-blue-900/20 overflow-hidden transition-all duration-300">
                <button
                  type="button"
                  onClick={() => setShowInfoDailyAmount(!showInfoDailyAmount)}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-blue-50/60 dark:hover:bg-blue-900/20 text-blue-700 dark:text-blue-400 font-bold text-xs"
                >
                  <div className="flex items-center gap-2">
                    <Info className="w-4 h-4 text-blue-500 shrink-0 select-none" />
                    <span>توضيح تفاصيل نظام خطة الحفظ ({planType === "seven_castles" ? "القلاع السبع" : planType === "flexible" ? "الخطة المرنة" : "خطة الأجزاء"})</span>
                  </div>
                  {showInfoDailyAmount ? (
                    <ChevronUp className="w-4 h-4 text-blue-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-blue-500" />
                  )}
                </button>
                
                <AnimatePresence initial={false}>
                  {showInfoDailyAmount && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="border-t border-blue-100 dark:border-blue-900/20"
                    >
                      <div className="p-4 text-[11px] text-blue-700 dark:text-blue-400 leading-relaxed text-right w-full space-y-2">
                        {planType === "seven_castles" ? (
                          <div className="space-y-1">
                            <p className="font-bold text-blue-800 dark:text-blue-300">
                              نظام خطة القلاع السبع المتواصلة:
                            </p>
                            <p>
                              • تتكون الخطة من ٧ قلاع (كل قلعة تتكون من ٦ أيام حفظ موزعة
                              بشكل متسلسل ومستمر على أيام الحفظ).
                            </p>
                            <p>
                              • أيام الحفظ الأسبوعية هي: الأول والثاني والرابع والخامس.
                              تكتمل كل قلعة في ٦ أيام حفظ ممتدة عبر الأسابيع وتبدأ
                              القلعة التي تليها مباشرة.
                            </p>
                            <p>
                              • اليوم الأول والثاني: حفظ جديد للمقدار المتسلسل من القلعة
                              النشطة.
                            </p>
                            <p>
                              • اليوم الثالث: تثبيت وتسميع لمحفوظ يومي الحفظ الأول
                              والثاني.
                            </p>
                            <p>
                              • اليوم الرابع والخامس: متابعة الحفظ المتسلسل لإكمال صفحات
                              القلعة والانتقال للقلعة التالية بشكل مستمر ومتناسق.
                            </p>
                            <p>
                              • اليوم السادس: تثبيت وتسميع لمحفوظ يومي الحفظ الرابع
                              والخامس.
                            </p>
                            <p>
                              • مع نهاية كل قلعة، تضاف في الأسابيع التالية مهمة مراجعة
                              القلعة المنتهية موزعة على أيام الأسبوع (القلعة ١ الأحد، ٢
                              الإثنين، ٣ الثلاثاء، ٤ الأربعاء، ٥ الخميس، ٦ الجمعة، ٧
                              السبت).
                            </p>
                            <div className="pt-2 border-t border-blue-100 dark:border-blue-900/20 mt-2 flex justify-end">
                              <a
                                href="/7 Forts Book.pdf"
                                download="7 Forts Book.pdf"
                                className="inline-flex items-center gap-1.5 px-3 py-1 bg-white dark:bg-[#1A1A1A] text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-zinc-700 rounded-lg text-[9px] font-bold hover:bg-blue-50 dark:hover:bg-zinc-700 transition-all shadow-sm active:scale-95"
                              >
                                <Download className="w-3.5 h-3.5 text-blue-500" />
                                <span>انقر لتحميل منهج القلاع السبع</span>
                              </a>
                            </div>
                          </div>
                        ) : planType === "flexible" ? (
                          <p>
                            في الخطة المرنة يمكنك تفصيل الأيام التي ترغب في تفعيل مهام
                            الحفظ أو المراجعة التراكمية أو تثبيت القريب فيها بكل حرية.
                          </p>
                        ) : (
                          <div className="space-y-1">
                            <p>
                              تبدأ الخطة الأسبوعية حسب اليوم الأول الذي تحدده. أيام الحفظ هي (اليوم الأول - اليوم الخامس)، واليوم السادس للمراجعة الأسبوعية ، واليوم السابع للمراجعة والتثبيت التراكمي والتسميع، وتحتوي الخطة على مراجعة المحفوظ القريب ومراجعة المحفظ القديم كالتالي:
                            </p>
                            <ul className="list-disc list-inside space-y-1 mt-1 text-gray-500 dark:text-gray-400">
                              <li>اليوم الأول: (استماع + حفظ جديد + تثبيت + تسميع).+ مراجعة القديم غيبا</li>
                              <li>اليوم الثاني: (استماع + حفظ جديد + تثبيت) + مراجعة القريب + تسميع + مراجعة التراكمي غيباً.</li>
                              <li>اليوم الثالث: (استماع + حفظ جديد + تثبيت) + مراجعة القريب + تسميع .+ مراجعة القديم غيبا</li>
                              <li>اليوم الرابع: (استماع + حفظ جديد + تثبيت) + مراجعة القريب + تسميع + مراجعة التراكمي غيباً.</li>
                              <li>اليوم الخامس: (استماع + حفظ جديد + تثبيت) + مراجعة القريب + تسميع .+ مراجعة القديم غيبا</li>
                              <li>اليوم السادس: مراجعة مكررة لمحفوظ الأسبوع الحالي غيبا + مراجعة القديم غيبا</li>
                              <li>اليوم السابع: مراجعة تراكمية مكررة لجميع محفوظ الأسبوع الحالي والأسابيع السابقة + تسميع تراكمي شامل. + مراجعة القديم غيبا</li>
                            </ul>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Flexible Plan Days Settings */}
              {planType === "flexible" && (
                <div className="space-y-6 pt-2 border-t border-gray-100 dark:border-white/5">
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <h3 className="text-sm font-bold text-[#1A2E1A] dark:text-[#D4AF37]">
                        تخصيص أيام الخطة المرنة
                      </h3>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-gray-100 dark:border-white/10">
                      <table className="w-full text-right text-xs">
                        <thead className="bg-gray-50 dark:bg-white/5 text-gray-500 dark:text-gray-400 border-b border-gray-100 dark:border-white/10">
                          <tr>
                            <th className="py-3 px-2 font-bold whitespace-nowrap">
                              اليوم
                            </th>
                            <th className="py-3 px-2 font-bold whitespace-nowrap text-center">
                              حفظ جديد وتثبيت
                            </th>
                            <th className="py-3 px-2 font-bold whitespace-nowrap text-center">
                              تثبيت القريب
                            </th>
                            <th className="py-3 px-2 font-bold whitespace-nowrap text-center">
                              مراجعة المتراكم/القديم
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-white/5">
                          {[
                            { id: 0, label: "الأحد" },
                            { id: 1, label: "الإثنين" },
                            { id: 2, label: "الثلاثاء" },
                            { id: 3, label: "الأربعاء" },
                            { id: 4, label: "الخميس" },
                            { id: 5, label: "الجمعة" },
                            { id: 6, label: "السبت" },
                          ].map((day) => {
                            // Adjust visual day offset base on firstDayOfWeek
                            const d = (day.id + firstDayOfWeek) % 7;
                            const config = flexibleDayConfigs[d] || {
                              hasMemorization: false,
                              hasFixation: false,
                              hasReview: false,
                              hasCumulativeReview: false,
                              hasOldMemorizationReview: false,
                            };
                            return (
                              <tr
                                key={d}
                                className="hover:bg-gray-50/50 dark:hover:bg-white/[0.02] transition-colors"
                              >
                                <td className="py-3 px-2 font-bold text-gray-700 dark:text-gray-200">
                                  {
                                    [
                                      "الأحد",
                                      "الإثنين",
                                      "الثلاثاء",
                                      "الأربعاء",
                                      "الخميس",
                                      "الجمعة",
                                      "السبت",
                                    ][d]
                                  }
                                </td>
                                <td className="py-3 px-2 text-center">
                                  <label className="inline-flex items-center cursor-pointer justify-center">
                                    <input
                                      type="checkbox"
                                      className="sr-only peer"
                                      checked={config.hasMemorization}
                                      onChange={(e) => {
                                        setFlexibleDayConfigs((prev) => ({
                                          ...prev,
                                          [d]: {
                                            ...prev[d],
                                            hasMemorization: e.target.checked,
                                          },
                                        }));
                                      }}
                                    />
                                    <div className="relative w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-gray-700 peer-checked:bg-emerald-600 dark:peer-checked:bg-emerald-500 after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:after:translate-x-5 rtl:peer-checked:after:-translate-x-5 shadow-inner"></div>
                                  </label>
                                </td>
                                <td className="py-3 px-2 text-center">
                                  <label className="inline-flex items-center cursor-pointer justify-center">
                                    <input
                                      type="checkbox"
                                      className="sr-only peer"
                                      checked={
                                        config.hasReview || config.hasFixation
                                      }
                                      onChange={(e) => {
                                        setFlexibleDayConfigs((prev) => ({
                                          ...prev,
                                          [d]: {
                                            ...prev[d],
                                            hasReview: e.target.checked,
                                            hasFixation: e.target.checked,
                                          },
                                        }));
                                      }}
                                    />
                                    <div className="relative w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-gray-700 peer-checked:bg-emerald-600 dark:peer-checked:bg-emerald-500 after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:after:translate-x-5 rtl:peer-checked:after:-translate-x-5 shadow-inner"></div>
                                  </label>
                                </td>
                                <td className="py-3 px-2 text-center">
                                  <label className="inline-flex items-center cursor-pointer justify-center">
                                    <input
                                      type="checkbox"
                                      className="sr-only peer"
                                      checked={
                                        config.hasCumulativeReview ||
                                        config.hasOldMemorizationReview
                                      }
                                      onChange={(e) => {
                                        setFlexibleDayConfigs((prev) => ({
                                          ...prev,
                                          [d]: {
                                            ...prev[d],
                                            hasCumulativeReview:
                                              e.target.checked,
                                            hasOldMemorizationReview:
                                              e.target.checked,
                                          },
                                        }));
                                      }}
                                    />
                                    <div className="relative w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-gray-700 peer-checked:bg-emerald-600 dark:peer-checked:bg-emerald-500 after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:after:translate-x-5 rtl:peer-checked:after:-translate-x-5 shadow-inner"></div>
                                  </label>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Flexible Plan Duration/Mosque Settings */}
                  <div className="space-y-4 p-4 bg-[#D4AF37]/5 dark:bg-[#D4AF37]/2 rounded-2xl border border-[#D4AF37]/10">
                    <div>
                      <h4 className="text-xs font-bold text-[#1A2E1A] dark:text-[#D4AF37] mb-1">
                        مدة أو فترة تفعيل الخطة (مثالي للبرامج والمسابقات
                        المسجدية)
                      </h4>
                      <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed">
                        للبرامج المسجدية أو الدورات الصيفية والقرآنية، يمكنك قصر
                        تفعيل مهام هذه الخطة على فترة زمنية محددة أو عدد أسابيع
                        معيّن، لتقف تلقائياً عند انتهائها.
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2 bg-gray-100/50 dark:bg-black/20 p-1 rounded-xl">
                      {[
                        { id: "unlimited", label: "مستمر ومفتوح" },
                        { id: "weeks", label: "محدد بالأسابيع" },
                        { id: "range", label: "من .. إلى (تواريخ)" },
                      ].map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() =>
                            setFlexibleDurationMode(mode.id as any)
                          }
                          className={`py-2 rounded-lg text-[10px] font-bold transition-all text-center ${
                            flexibleDurationMode === mode.id
                              ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                              : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300"
                          }`}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>

                    {flexibleDurationMode === "weeks" && (
                      <div className="pt-2 flex justify-between items-center gap-4 border-t border-gray-100 dark:border-white/5">
                        <div>
                          <span className="text-xs font-bold block dark:text-white">
                            عدد أسابيع البرنامج
                          </span>
                          <span className="text-[9px] text-gray-400 dark:text-gray-500 block">
                            يقف تفعيل المهام تلقائياً بعد انقضاء هذه الأسابيع
                          </span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setFlexibleDurationWeeks(
                                Math.max(1, flexibleDurationWeeks - 1),
                              )
                            }
                            className="w-8 h-8 rounded-full bg-white dark:bg-[#2C2C2C] shadow flex items-center justify-center text-[#1A2E1A] dark:text-white active:scale-95 text-xs font-bold border border-gray-100 dark:border-transparent"
                          >
                            -
                          </button>
                          <input
                            type="number"
                            min="1"
                            value={flexibleDurationWeeks}
                            onChange={(e) =>
                              setFlexibleDurationWeeks(
                                Math.max(1, parseInt(e.target.value) || 1),
                              )
                            }
                            onFocus={(e) => e.target.select()}
                            className="text-sm font-bold dark:text-white w-12 text-center bg-transparent border-none p-0 focus:ring-0"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setFlexibleDurationWeeks(
                                flexibleDurationWeeks + 1,
                              )
                            }
                            className="w-8 h-8 rounded-full bg-white dark:bg-[#2C2C2C] shadow flex items-center justify-center text-[#1A2E1A] dark:text-white active:scale-95 text-xs font-bold border border-gray-100 dark:border-transparent"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    )}

                    {flexibleDurationMode === "range" && (
                      <div className="pt-2 space-y-2 border-t border-gray-100 dark:border-white/5">
                        <div>
                          <span className="text-xs font-bold block dark:text-white">
                            تاريخ انتهاء البرنامج
                          </span>
                          <span className="text-[9px] text-gray-400 dark:text-gray-500 block">
                            من{" "}
                            {startDate
                              ? new Date(startDate).toLocaleDateString(
                                  "ar-EG",
                                  {
                                    year: "numeric",
                                    month: "long",
                                    day: "numeric",
                                  },
                                )
                              : "..."}{" "}
                            إلى التاريخ المحدد أدناه:
                          </span>
                        </div>
                        <div className="relative">
                          <CalendarIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-gray-500 pointer-events-none" />
                          <input
                            type="date"
                            value={flexibleEndDate}
                            onChange={(e) => setFlexibleEndDate(e.target.value)}
                            className="w-full bg-white dark:bg-[#1A1A1A] dark:text-white border border-gray-100 dark:border-white/10 rounded-xl pr-3 pl-10 py-2.5 text-xs focus:ring-2 focus:ring-[#D4AF37] transition-all"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <GlobalPresetMemorizationSection
              selectedGlobalPresetId={selectedGlobalPresetId}
              onSelectGlobalPreset={(preset) => {
                setSelectedGlobalPresetId(preset.id);
                setDailyAmount(preset.defaultDailyAmount);
                setGlobalPresetDailyAmount(preset.defaultDailyAmount);
                setFixationRepetitions(preset.defaultFixationReps);
                setGlobalPresetFixationReps(preset.defaultFixationReps);
                if (
                  !planName ||
                  planName === "خطة حفظ" ||
                  planName.startsWith("خطة حفظ") ||
                  GLOBAL_MEMORIZATION_PRESETS.some((p) => p.title === planName)
                ) {
                  setPlanName(preset.title);
                }
              }}
              globalPresetCategory={globalPresetCategory}
              setGlobalPresetCategory={setGlobalPresetCategory}
              globalPresetStartMode={globalPresetStartMode}
              setGlobalPresetStartMode={setGlobalPresetStartMode}
              startPage={startPage}
              setStartPage={setStartPage}
              endPage={endPage}
              setEndPage={setEndPage}
              isSevenCastlesDescending={isSevenCastlesDescending}
              setIsSevenCastlesDescending={setIsSevenCastlesDescending}
              dailyAmount={dailyAmount}
              setDailyAmount={setDailyAmount}
              fixationRepetitions={fixationRepetitions}
              setFixationRepetitions={setFixationRepetitions}
              hasOldMemorization={hasOldMemorization}
              setHasOldMemorization={setHasOldMemorization}
              oldMemType={oldMemType}
              setOldMemType={setOldMemType}
              selectedOldJuzs={selectedOldJuzs}
              toggleOldJuz={toggleOldJuz}
              oldMemorizationRanges={oldMemorizationRanges}
              updateRange={updateRange}
              removeRange={removeRange}
              addRange={addRange}
              selectedOldSurahs={selectedOldSurahs}
              toggleOldSurah={toggleOldSurah}
            />
          )}
        </div>

        {planType !== "global_preset" && (
          <>
            {/* الخطوة الثالثة: تكرار المهام وتثبيتها لخطط الحفظ */}
            <div className="bg-white dark:bg-indigo-950/10 p-5 sm:p-6 rounded-[24px] border border-indigo-500/20 border-r-4 border-r-indigo-500 shadow-sm space-y-5 transition-colors">
              <div className="flex items-center gap-3 border-b border-indigo-500/10 pb-3">
                <span className="w-8 h-8 rounded-full bg-indigo-500 text-white flex items-center justify-center font-bold text-sm">
                  ٣
                </span>
                <h3 className="font-extrabold text-[#1A2E1A] dark:text-indigo-400 text-base">
                  تكرار وتثبيت المهام اليومية والأسبوعية
                </h3>
              </div>

              {/* Repetitions Customization Section */}
              <div className="space-y-4 pt-2 border-t border-gray-100 dark:border-white/5">
                <h3 className="text-sm font-bold text-[#1A2E1A] dark:text-[#D4AF37]">
                  تكرار المهام في الخطة
                </h3>

                {/* Daily Fixation Repetition */}
                <div className="p-4 bg-gray-50 dark:bg-white/5 rounded-2xl space-y-3">
                  <div className="flex justify-between items-center">
                    <div className="pl-2">
                      <span className="text-xs font-bold block dark:text-white">
                        {planType === "seven_castles"
                          ? "تكرار التثبيت للحفظ في اليوم الأول والثاني والرابع والخامس"
                          : "تكرار التثبيت للحفظ اليومي"}
                      </span>
                      <span className="text-[10px] text-gray-400 dark:text-gray-500 block">
                        {planType === "seven_castles"
                          ? "عدد مرات تكرار قراءة المقدار الجديد لتثبيته في نفس اليوم"
                          : "عدد مرات قراءة المقدار الجديد لتثبيته في نفس اليوم"}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setDailyFixationRepetitions(
                            Math.max(1, dailyFixationRepetitions - 1),
                          )
                        }
                        className="w-8 h-8 rounded-full bg-white dark:bg-[#2C2C2C] shadow flex items-center justify-center text-[#1A2E1A] dark:text-white active:scale-95 text-sm font-bold border border-gray-100 dark:border-transparent"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        min="1"
                        value={dailyFixationRepetitions}
                        onChange={(e) =>
                          setDailyFixationRepetitions(
                            Math.max(1, parseInt(e.target.value) || 1),
                          )
                        }
                        onFocus={(e) => e.target.select()}
                        className="text-lg font-bold dark:text-white w-14 text-center bg-transparent border-none p-0 focus:ring-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDailyFixationRepetitions(
                            dailyFixationRepetitions + 1,
                          )
                        }
                        className="w-8 h-8 rounded-full bg-white dark:bg-[#2C2C2C] shadow flex items-center justify-center text-[#1A2E1A] dark:text-white active:scale-95 text-sm font-bold border border-gray-100 dark:border-transparent"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                {/* Weekly Review Repetition */}
                <div className="p-4 bg-gray-50 dark:bg-white/5 rounded-2xl space-y-3">
                  <div className="flex justify-between items-center">
                    <div className="pl-2">
                      <span className="text-xs font-bold block dark:text-white">
                        {planType === "seven_castles"
                          ? "تكرار المراجعة في اليوم الثالث والسادس"
                          : "تكرار مراجعة الحفظ الأسبوعي"}
                      </span>
                      <span className="text-[10px] text-gray-400 dark:text-gray-500 block">
                        {planType === "seven_castles"
                          ? "عدد مرات تكرار مراجعة وتسميع محفوظ الأيام السابقة لتثبيته"
                          : "عدد مرات مراجعة المجموع الأسبوعي"}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setWeeklyReviewRepetitions(
                            Math.max(1, weeklyReviewRepetitions - 1),
                          )
                        }
                        className="w-8 h-8 rounded-full bg-white dark:bg-[#2C2C2C] shadow flex items-center justify-center text-[#1A2E1A] dark:text-white active:scale-95 text-sm font-bold border border-gray-100 dark:border-transparent"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        min="1"
                        value={weeklyReviewRepetitions}
                        onChange={(e) =>
                          setWeeklyReviewRepetitions(
                            Math.max(1, parseInt(e.target.value) || 1),
                          )
                        }
                        onFocus={(e) => e.target.select()}
                        className="text-lg font-bold dark:text-white w-14 text-center bg-transparent border-none p-0 focus:ring-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setWeeklyReviewRepetitions(
                            weeklyReviewRepetitions + 1,
                          )
                        }
                        className="w-8 h-8 rounded-full bg-white dark:bg-[#2C2C2C] shadow flex items-center justify-center text-[#1A2E1A] dark:text-white active:scale-95 text-sm font-bold border border-gray-100 dark:border-transparent"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                {/* Cumulative Review Repetition */}
                {planType !== "seven_castles" && (
                  <div className="p-4 bg-gray-50 dark:bg-white/5 rounded-2xl space-y-3">
                    <div className="flex justify-between items-center">
                      <div className="pl-2">
                        <span className="text-xs font-bold block dark:text-white">
                          تكرار المراجعة التراكمية
                        </span>
                        <span className="text-[10px] text-gray-400 dark:text-gray-500 block">
                          عدد مرات قراءة كامل المحفوظ السابق تراكمياً
                        </span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setCumulativeReviewRepetitions(
                              Math.max(1, cumulativeReviewRepetitions - 1),
                            )
                          }
                          className="w-8 h-8 rounded-full bg-white dark:bg-[#2C2C2C] shadow flex items-center justify-center text-[#1A2E1A] dark:text-white active:scale-95 text-sm font-bold border border-gray-100 dark:border-transparent"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min="1"
                          value={cumulativeReviewRepetitions}
                          onChange={(e) =>
                            setCumulativeReviewRepetitions(
                              Math.max(1, parseInt(e.target.value) || 1),
                            )
                          }
                          onFocus={(e) => e.target.select()}
                          className="text-lg font-bold dark:text-white w-14 text-center bg-transparent border-none p-0 focus:ring-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setCumulativeReviewRepetitions(
                              cumulativeReviewRepetitions + 1,
                            )
                          }
                          className="w-8 h-8 rounded-full bg-white dark:bg-[#2C2C2C] shadow flex items-center justify-center text-[#1A2E1A] dark:text-white active:scale-95 text-sm font-bold border border-gray-100 dark:border-transparent"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* الخطوة الرابعة: المحفوظ السابق (مراجعة القديم) لخطط الحفظ */}
            <div className="bg-white dark:bg-rose-950/10 p-5 sm:p-6 rounded-[24px] border border-rose-500/20 border-r-4 border-r-rose-500 shadow-sm space-y-4 transition-colors">
              <div className="flex items-center gap-3 border-b border-rose-500/10 pb-3">
                <span className="w-8 h-8 rounded-full bg-rose-500 text-white flex items-center justify-center font-bold text-sm">
                  ٤
                </span>
                <h3 className="font-extrabold text-[#1A2E1A] dark:text-rose-400 text-base font-rtl">
                  المحفوظ السابق (مراجعة القديم)
                </h3>
              </div>

              {/* Old Memorization Selector Panel */}
              <div className="space-y-4 pt-4 border-t border-gray-100 dark:border-white/5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-[#1A2E1A] dark:text-[#D4AF37]">
                      المحفوظ السابق (مراجعة القديم)
                    </h3>
                    <p className="text-[10px] text-gray-400 dark:text-gray-500">
                      تضمين مراجعة مستمرة لأجزاء أو سور تم حفظها مسبقاً
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasOldMemorization}
                      onChange={(e) => setHasOldMemorization(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-gray-200 dark:bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600 dark:peer-checked:bg-emerald-500"></div>
                  </label>
                </div>

                {hasOldMemorization && (
                  <div className="p-5 bg-amber-50/20 dark:bg-amber-950/5 border border-amber-500/10 dark:border-amber-500/5 rounded-2xl space-y-4">
                    {/* Selector Tabs */}
                    <div className="flex p-1 bg-gray-50 dark:bg-black/20 rounded-xl gap-1">
                      <button
                        type="button"
                        onClick={() => handleOldMemTabChange("range")}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          oldMemType === "range"
                            ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                            : "text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                        }`}
                      >
                        تحديد بالنطاقات (الصفحات)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOldMemTabChange("juz")}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          oldMemType === "juz"
                            ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                            : "text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                        }`}
                      >
                        تحديد بالأجزاء
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOldMemTabChange("surah")}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          oldMemType === "surah"
                            ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                            : "text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                        }`}
                      >
                        تحديد بالسور
                      </button>
                    </div>

                    {/* Selection widgets */}
                    {oldMemType === "range" ? (
                      <div className="space-y-3">
                        <div className="flex justify-between items-center text-xs">
                          <span className="font-bold text-gray-600 dark:text-gray-300">
                            نطاقات المحفوظ القديم ({oldMemorizationRanges.length}):
                          </span>
                          {oldMemorizationRanges.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setOldMemorizationRanges([]);
                                setOldMemVerseRanges([]);
                              }}
                              className="text-red-500 hover:underline text-[10px]"
                            >
                              مسح النطاقات
                            </button>
                          )}
                        </div>

                        {oldMemorizationRanges.length === 0 && (
                          <div className="p-3 rounded-xl border border-dashed border-amber-500/30 bg-white/60 dark:bg-black/20 text-[11px] text-gray-500 dark:text-gray-400 text-center">
                            لا توجد نطاقات صفحات كاملة محددة حالياً. أضف نطاقاً جديداً أو حدد من تبويب الأجزاء أو السور.
                          </div>
                        )}

                        <div className="space-y-2.5">
                          {oldMemorizationRanges.map((range, index) => {
                            const pagesInRange = Math.max(
                              0,
                              Math.abs(range.end - range.start) + 1,
                            );
                            return (
                              <div
                                key={index}
                                className="p-3.5 bg-white dark:bg-black/30 rounded-xl border border-amber-500/20 space-y-2.5 shadow-sm"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-[#1A2E1A] dark:text-[#D4AF37] flex items-center gap-1.5">
                                    <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-900 dark:text-amber-300 flex items-center justify-center text-[10px] font-bold">
                                      {index + 1}
                                    </span>
                                    النطاق {index + 1}
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-white/5 px-2 py-0.5 rounded-md">
                                      {pagesInRange} صفحة
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOldMemorizationRanges((prev) =>
                                          prev.filter((_, i) => i !== index),
                                        );
                                      }}
                                      className="text-red-500 hover:text-red-700 dark:hover:text-red-400 p-1 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/20 transition-all"
                                      title="حذف هذا النطاق"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                  <div className="space-y-1">
                                    <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400">
                                      من صفحة (بداية النطاق):
                                    </label>
                                    <input
                                      type="number"
                                      min={1}
                                      max={604}
                                      value={range.start}
                                      onFocus={(e) => e.target.select()}
                                      onChange={(e) => {
                                        const val = Math.min(
                                          604,
                                          Math.max(
                                            1,
                                            parseInt(e.target.value) || 1,
                                          ),
                                        );
                                        setOldMemorizationRanges((prev) =>
                                          prev.map((r, i) =>
                                            i === index
                                              ? { ...r, start: val }
                                              : r,
                                          ),
                                        );
                                      }}
                                      className="w-full bg-gray-50 dark:bg-white/5 dark:text-white border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-[#D4AF37] outline-none transition-all"
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400">
                                      إلى صفحة (نهاية النطاق):
                                    </label>
                                    <input
                                      type="number"
                                      min={1}
                                      max={604}
                                      value={range.end}
                                      onFocus={(e) => e.target.select()}
                                      onChange={(e) => {
                                        const val = Math.min(
                                          604,
                                          Math.max(
                                            1,
                                            parseInt(e.target.value) || 1,
                                          ),
                                        );
                                        setOldMemorizationRanges((prev) =>
                                          prev.map((r, i) =>
                                            i === index
                                              ? { ...r, end: val }
                                              : r,
                                          ),
                                        );
                                      }}
                                      className="w-full bg-gray-50 dark:bg-white/5 dark:text-white border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-[#D4AF37] outline-none transition-all"
                                    />
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const lastRange =
                              oldMemorizationRanges[
                                oldMemorizationRanges.length - 1
                              ];
                            const nextStart = lastRange
                              ? Math.min(
                                  604,
                                  Math.max(lastRange.start, lastRange.end) + 1,
                                )
                              : 1;
                            const nextEnd = Math.min(604, nextStart + 19);
                            setOldMemorizationRanges((prev) => [
                              ...prev,
                              { start: nextStart, end: nextEnd },
                            ]);
                          }}
                          className="w-full py-2.5 px-4 bg-white dark:bg-white/5 border border-dashed border-[#1A2E1A]/30 dark:border-[#D4AF37]/30 hover:border-[#1A2E1A] dark:hover:border-[#D4AF37] rounded-xl text-xs font-bold text-[#1A2E1A] dark:text-[#D4AF37] flex items-center justify-center gap-2 transition-all hover:bg-gray-50 dark:hover:bg-white/10 active:scale-[0.99]"
                        >
                          <Plus className="w-4 h-4" />
                          <span>+ إضافة نطاق آخر للمحفوظ القديم</span>
                        </button>
                      </div>
                    ) : oldMemType === "juz" ? (
                      <div className="space-y-3">
                        <div className="flex justify-between items-center text-xs">
                          <span className="font-bold text-gray-500 dark:text-gray-400">
                            اختر الأجزاء المحفوظة سابقاً:
                          </span>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedOldJuzs(
                                  Array.from({ length: 30 }, (_, i) => i + 1),
                                );
                                setOldMemVerseRanges([]);
                              }}
                              className="text-[#D4AF37] hover:underline font-bold text-[10px]"
                            >
                              تحديد الكل
                            </button>
                            <span className="text-gray-300">|</span>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedOldJuzs([]);
                                setOldMemVerseRanges([]);
                              }}
                              className="text-gray-400 hover:underline text-[10px]"
                            >
                              إلغاء الكل
                            </button>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[10px] text-gray-500 dark:text-gray-400">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-3 h-3 rounded bg-[#1A2E1A] dark:bg-[#D4AF37] inline-block" />
                            جزء كامل
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-3 h-3 rounded border-2 border-dashed border-amber-500 dark:border-[#D4AF37] bg-amber-50 dark:bg-amber-950/30 inline-block" />
                            محفوظ جزئياً (اضغط لإكماله كاملاً)
                          </span>
                        </div>
                        <div className="grid grid-cols-5 gap-2 max-h-48 overflow-y-auto pr-1">
                          {Array.from({ length: 30 }, (_, i) => i + 1).map(
                            (n) => {
                              const status = oldMemCoverage.juzStatus[n];
                              const isSelected = selectedOldJuzs.includes(n);
                              const isPartial = !isSelected && status === "partial";
                              return (
                                <button
                                  key={n}
                                  type="button"
                                  title={
                                    isPartial
                                      ? `الجزء ${n} محفوظ جزئياً — اضغط لتحديده كاملاً`
                                      : `الجزء ${n}`
                                  }
                                  onClick={() => toggleOldJuz(n)}
                                  className={`py-2 rounded-xl text-xs font-bold transition-all flex flex-col items-center gap-0.5 ${
                                    isSelected
                                      ? "bg-[#1A2E1A] dark:bg-[#D4AF37] text-white dark:text-[#1A1A1A] shadow-sm border-2 border-transparent"
                                      : isPartial
                                        ? "border-2 border-dashed border-amber-500 dark:border-[#D4AF37] bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100/80 dark:hover:bg-amber-900/40"
                                        : "bg-gray-50 dark:bg-white/5 text-gray-400 border-2 border-transparent hover:bg-gray-100 dark:hover:bg-white/10"
                                  }`}
                                >
                                  <span>جزء {n}</span>
                                  {isPartial && (
                                    <span className="text-[9px] font-bold opacity-85 leading-none">
                                      جزئي
                                    </span>
                                  )}
                                </button>
                              );
                            },
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {/* Search box */}
                        <div className="relative">
                          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                          <input
                            type="text"
                            placeholder="ابحث عن سورة للمراجعة..."
                            value={surahSearch}
                            onChange={(e) => setSurahSearch(e.target.value)}
                            className="w-full bg-gray-50 dark:bg-white/5 dark:text-white border-none rounded-xl pr-9 pl-4 py-2.5 text-xs focus:ring-1 focus:ring-[#D4AF37] transition-all"
                          />
                        </div>

                        <div className="flex justify-between items-center text-xs">
                          <span className="font-bold text-gray-500 dark:text-gray-400">
                            السور الكاملة ({selectedOldSurahs.length})
                            {(() => {
                              const partialCount = SURAH_METADATAList.filter(
                                (s) =>
                                  !selectedOldSurahs.includes(s.name) &&
                                  oldMemCoverage.surahStatus[s.name] === "partial",
                              ).length;
                              return partialCount > 0 ? ` • الجزئية (${partialCount})` : "";
                            })()}
                          </span>
                          {(selectedOldSurahs.length > 0 || oldMemVerseRanges.length > 0) && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedOldSurahs([]);
                                setOldMemVerseRanges([]);
                              }}
                              className="text-red-500 hover:underline text-[10px]"
                            >
                              مسح التحديد
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-[10px] text-gray-500 dark:text-gray-400">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-3 h-3 rounded bg-[#1A2E1A] dark:bg-[#D4AF37] inline-block" />
                            سورة كاملة
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-3 h-3 rounded border-2 border-dashed border-amber-500 dark:border-[#D4AF37] bg-amber-50 dark:bg-amber-950/30 inline-block" />
                            محفوظة جزئياً (اضغط لإكمالها كاملة)
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5 max-h-52 overflow-y-auto pr-1">
                          {SURAH_METADATAList.filter((s) =>
                            s.name.includes(surahSearch),
                          ).map((s) => {
                            const isSelected = selectedOldSurahs.includes(s.name);
                            const isPartial =
                              !isSelected &&
                              oldMemCoverage.surahStatus[s.name] === "partial";
                            const partialIntervals = isPartial
                              ? oldMemCoverage.verseMap[s.name] || []
                              : [];
                            const partialLabel = isPartial
                              ? formatSurahIntervalsShort(partialIntervals)
                              : "";
                            return (
                              <div key={s.name} className="relative group">
                                <button
                                  type="button"
                                  title={
                                    isPartial
                                      ? `سورة ${s.name} محفوظة جزئياً (الآيات ${partialLabel}) — اضغط لتحديدها كاملة`
                                      : `سورة ${s.name}`
                                  }
                                  onClick={() => toggleOldSurah(s.name)}
                                  className={`w-full py-2 px-1.5 rounded-xl text-xs font-bold transition-all text-center flex flex-col items-center justify-center gap-0.5 ${
                                    isSelected
                                      ? "bg-[#1A2E1A] dark:bg-[#D4AF37] border-2 border-transparent text-white dark:text-[#1A1A1A] shadow-sm"
                                      : isPartial
                                        ? "border-2 border-dashed border-amber-500 dark:border-[#D4AF37] bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100/80 dark:hover:bg-amber-900/40"
                                        : "bg-gray-50/50 dark:bg-white/5 border-2 border-transparent text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"
                                  }`}
                                >
                                  <span className="flex items-center justify-center gap-1 max-w-full">
                                    {isSelected && (
                                      <Check className="w-3 h-3 shrink-0" />
                                    )}
                                    <span className="truncate">{s.name}</span>
                                  </span>
                                  {isPartial && (
                                    <span className="text-[9px] font-bold opacity-85 leading-none truncate max-w-full">
                                      جزئي ({partialLabel})
                                    </span>
                                  )}
                                </button>
                                {isPartial && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      clearPartialOldSurah(s.name);
                                    }}
                                    title={`إزالة سورة ${s.name} من المحفوظ القديم`}
                                    className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center shadow-sm hover:bg-red-600 transition-colors"
                                  >
                                    ×
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Partial Surah Ayah Ranges (combinable with page ranges, juzs, or full surahs) */}
                    <div className="space-y-2.5 pt-3 border-t border-amber-500/15">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-bold text-amber-900 dark:text-amber-200 block">
                            سورة محفوظة جزئياً (من آية إلى آية)
                          </span>
                          <span className="text-[10px] text-gray-500 dark:text-gray-400 block">
                            يمكنك إضافتها بجانب النطاقات أو السور الكاملة حتى لا تُحسب آيات السورة المجاورة ضمن المحفوظ القديم
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setOldMemVerseRanges((prev) => [
                              ...prev,
                              { surah: "غافر", start: 1, end: 33 },
                            ]);
                          }}
                          className="shrink-0 py-1.5 px-2.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-900 dark:text-amber-200 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-all"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>إضافة آيات سورة</span>
                        </button>
                      </div>

                      {oldMemVerseRanges.length > 0 && (() => {
                        const indexed = oldMemVerseRanges.map((vr, idx) => {
                          const meta = SURAH_METADATAList.find((s) => s.name === vr.surah) || SURAH_METADATAList[0];
                          const minV = Math.min(vr.start, vr.end);
                          const maxSelV = Math.max(vr.start, vr.end);
                          const isFullCarryover = oldMemType !== "surah" && minV <= 1 && maxSelV >= meta.endVerse;
                          return { vr, idx, meta, isFullCarryover };
                        });
                        const fullCarryover = indexed.filter((x) => x.isFullCarryover);
                        const partialItems = indexed.filter((x) => !x.isFullCarryover);
                        return (
                          <div className="space-y-2">
                            {fullCarryover.length > 0 && (
                              <div className="p-2.5 bg-white/70 dark:bg-black/20 rounded-xl border border-amber-500/15 space-y-1.5">
                                <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 block">
                                  سور كاملة مرتبطة من تبويب السور ({fullCarryover.length}):
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                  {fullCarryover.map(({ idx, meta }) => (
                                    <span
                                      key={idx}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#1A2E1A]/10 dark:bg-[#D4AF37]/15 text-[#1A2E1A] dark:text-[#D4AF37] text-[10px] font-bold"
                                    >
                                      <span>سورة {meta.name}</span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setOldMemVerseRanges((prev) => prev.filter((_, i) => i !== idx))
                                        }
                                        title={`إزالة سورة ${meta.name}`}
                                        className="text-red-500 hover:text-red-700 font-bold"
                                      >
                                        ×
                                      </button>
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                            {partialItems.map(({ vr, idx, meta }, displayIdx) => {
                              const maxV = meta.endVerse;
                              const touchedPages = getPagesForVerseRange(meta.name, vr.start, vr.end);
                              const pLabel = touchedPages.length === 1
                                ? `ص ${touchedPages[0]}`
                                : touchedPages.length > 1
                                  ? `ص ${touchedPages[0]}-${touchedPages[touchedPages.length - 1]}`
                                  : "";
                              return (
                                <div
                                  key={idx}
                                  className="p-3 bg-white dark:bg-black/30 rounded-xl border border-dashed border-amber-500/40 space-y-2"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-bold text-[#1A2E1A] dark:text-[#D4AF37]">
                                      نطاق آيات {displayIdx + 1} {pLabel ? `(${pLabel})` : ""}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setOldMemVerseRanges((prev) => prev.filter((_, i) => i !== idx))
                                      }
                                      className="text-red-500 hover:text-red-700 p-1 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/20 transition-all"
                                      title="حذف النطاق"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                    <div className="col-span-2 space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400">
                                        السورة
                                      </label>
                                      <select
                                        value={meta.name}
                                        onChange={(e) => {
                                          const nextName = e.target.value;
                                          const nextMeta = SURAH_METADATAList.find((s) => s.name === nextName);
                                          setOldMemVerseRanges((prev) =>
                                            prev.map((item, i) =>
                                              i === idx
                                                ? { surah: nextName, start: 1, end: Math.min(nextMeta?.endVerse || 1, item.end || 1) }
                                                : item,
                                            ),
                                          );
                                        }}
                                        className="w-full bg-gray-50 dark:bg-white/5 dark:text-white border border-gray-200 dark:border-white/10 rounded-xl px-2.5 py-2 text-xs font-bold focus:ring-2 focus:ring-[#D4AF37] outline-none"
                                      >
                                        {SURAH_METADATAList.map((s) => (
                                          <option key={s.name} value={s.name}>
                                            سورة {s.name} ({s.endVerse} آية)
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400">
                                        من الآية
                                      </label>
                                      <input
                                        type="number"
                                        min={1}
                                        max={maxV}
                                        value={vr.start}
                                        onFocus={(e) => e.target.select()}
                                        onChange={(e) => {
                                          const val = Math.min(maxV, Math.max(1, parseInt(e.target.value) || 1));
                                          setOldMemVerseRanges((prev) =>
                                            prev.map((item, i) =>
                                              i === idx ? { ...item, start: val } : item,
                                            ),
                                          );
                                        }}
                                        className="w-full bg-gray-50 dark:bg-white/5 dark:text-white border border-gray-200 dark:border-white/10 rounded-xl px-2.5 py-2 text-xs font-bold focus:ring-2 focus:ring-[#D4AF37] outline-none"
                                      />
                                    </div>
                                    <div className="space-y-1">
                                      <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400">
                                        إلى الآية
                                      </label>
                                      <input
                                        type="number"
                                        min={1}
                                        max={maxV}
                                        value={vr.end}
                                        onFocus={(e) => e.target.select()}
                                        onChange={(e) => {
                                          const val = Math.min(maxV, Math.max(1, parseInt(e.target.value) || 1));
                                          setOldMemVerseRanges((prev) =>
                                            prev.map((item, i) =>
                                              i === idx ? { ...item, end: val } : item,
                                            ),
                                          );
                                        }}
                                        className="w-full bg-gray-50 dark:bg-white/5 dark:text-white border border-gray-200 dark:border-white/10 rounded-xl px-2.5 py-2 text-xs font-bold focus:ring-2 focus:ring-[#D4AF37] outline-none"
                                      />
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>

                    {/* Old Mem Review Mode Selector */}
                    <div className="space-y-3 pt-3 border-t border-amber-500/10">
                      <label className="text-xs font-bold text-amber-900 dark:text-amber-200">
                        مدة ختمة مراجعة المحفوظ القديم
                      </label>
                      <select
                        value={oldMemReviewMode}
                        onChange={(e) =>
                          setOldMemReviewMode(e.target.value as any)
                        }
                        className="w-full py-2.5 px-3.5 bg-white dark:bg-[#1A1A1A] border border-amber-500/25 rounded-xl text-xs font-extrabold text-[#1A2E1A] dark:text-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/50 hover:border-amber-500/40 outline-none transition-all shadow-sm"
                      >
                        <option value="auto">تلقائي (حسب الخطة)</option>
                        <option value="custom_days">تحديد عدد الأيام</option>
                        <option value="custom_amount">تحديد المقدار</option>
                      </select>

                      {oldMemReviewMode === "custom_days" && (
                        <div className="flex items-center gap-3 mt-2 bg-white dark:bg-[#1A1A1A] border border-amber-500/20 rounded-xl p-3">
                          <label className="text-xs text-amber-800 dark:text-amber-300 whitespace-nowrap">
                            عدد الأيام لختم القديم:
                          </label>
                          <input
                            type="number"
                            onFocus={(e) => e.target.select()}
                            min="1"
                            max="365"
                            value={oldMemCustomDays}
                            onChange={(e) =>
                              setOldMemCustomDays(parseInt(e.target.value) || 1)
                            }
                            className="w-full bg-transparent border-none text-left p-0 text-sm font-bold focus:ring-0"
                            dir="ltr"
                          />
                        </div>
                      )}

                      {oldMemReviewMode === "custom_amount" && (
                        <div className="space-y-3 mt-2">
                          <div className="flex items-center bg-white dark:bg-[#1A1A1A] border border-amber-500/20 rounded-xl p-1 gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setOldMemCustomAmountType("pages");
                                setOldMemCustomAmountValue(5);
                              }}
                              className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
                                oldMemCustomAmountType === "pages"
                                  ? "bg-[#1A2E1A] dark:bg-[#D4AF37] text-white dark:text-[#1A1A1A]"
                                  : "text-gray-500 hover:bg-gray-50 dark:hover:bg-white/5"
                              }`}
                            >
                              عدد الصفحات
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOldMemCustomAmountType("quarter_hizb");
                                setOldMemCustomAmountValue(2);
                              }}
                              className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
                                oldMemCustomAmountType === "quarter_hizb"
                                  ? "bg-[#1A2E1A] dark:bg-[#D4AF37] text-white dark:text-[#1A1A1A]"
                                  : "text-gray-500 hover:bg-gray-50 dark:hover:bg-white/5"
                              }`}
                            >
                              ربع حزب
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOldMemCustomAmountType("juz");
                                setOldMemCustomAmountValue(1);
                              }}
                              className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
                                oldMemCustomAmountType === "juz"
                                  ? "bg-[#1A2E1A] dark:bg-[#D4AF37] text-white dark:text-[#1A1A1A]"
                                  : "text-gray-500 hover:bg-gray-50 dark:hover:bg-white/5"
                              }`}
                            >
                              جزء
                            </button>
                          </div>
                          <div className="flex items-center gap-3 bg-white dark:bg-[#1A1A1A] border border-amber-500/20 rounded-xl p-3">
                            <label className="text-xs text-amber-800 dark:text-amber-300 whitespace-nowrap">
                              العدد المخصص:
                            </label>
                            <input
                              type="number"
                              onFocus={(e) => e.target.select()}
                              min="1"
                              max="604"
                              value={oldMemCustomAmountValue}
                              onChange={(e) =>
                                setOldMemCustomAmountValue(
                                  parseInt(e.target.value) || 1,
                                )
                              }
                              className="w-full bg-transparent border-none text-left p-0 text-sm font-bold focus:ring-0"
                              dir="ltr"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Summary / Stats of previous revision */}
                    {oldPagesCount > 0 ? (
                      <div className="bg-amber-500/10 dark:bg-amber-500/5 p-4 rounded-xl border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 space-y-2">
                        <div className="flex justify-between font-bold">
                          <span>إجمالي الصفحات المحددة:</span>
                          <span>{oldPagesCount} صفحة</span>
                        </div>
                        <div className="flex justify-between">
                          <span>تقريباً بالأجزاء:</span>
                          <span>{(oldPagesCount / 20).toFixed(1)} جزء</span>
                        </div>
                        <div className="border-t border-amber-500/10 my-2 pt-2 text-[10px] space-y-1.5">
                          <p className="font-bold text-amber-900 dark:text-amber-200">
                            ✦ طريقة مراجعة المحفوظ القديم:
                          </p>
                          {oldMemReviewMode === "custom_days" ? (
                            <p>
                              لقد اخترت مساراً مخصصاً لختم القديم، بحيث ستقسم
                              المراجعة على{" "}
                              <strong>{oldMemCustomDays} يوم</strong> (بمعدل{" "}
                              {Math.ceil(
                                oldPagesCount / Math.max(1, oldMemCustomDays),
                              )}{" "}
                              صفحة يومياً لليوم الفعلي للمراجعة).
                            </p>
                          ) : planType === "seven_castles" ? (
                            <>
                              {oldPagesCount <= 140 ? (
                                <p>
                                  المحفوظ القديم 7 أجزاء (140 صفحة) أو أقل، لذلك
                                  ستقسم المراجعة على <strong>7 أيام</strong>{" "}
                                  (بمعدل {Math.ceil(oldPagesCount / 7)} صفحة
                                  يومياً) لتختم المراجعة كل أسبوع.
                                </p>
                              ) : (
                                <p>
                                  المحفوظ القديم أكثر من 7 أجزاء، لذلك ستقسم
                                  المراجعة على <strong>14 يوماً</strong> (بمعدل{" "}
                                  {Math.ceil(oldPagesCount / 14)} صفحة يومياً)
                                  لتختم المراجعة كل أسبوعين.
                                </p>
                              )}
                            </>
                          ) : (
                            <>
                              {oldPagesCount <= 100 ? (
                                <p>
                                  المحفوظ القديم 5 أجزاء (100 صفحة) أو أقل، لذلك
                                  ستقسم المراجعة على{" "}
                                  <strong>5 أيام فعلية</strong> (بمعدل{" "}
                                  {Math.ceil(oldPagesCount / 5)} صفحة يومياً)
                                  لتختم المراجعة كل أسبوع.
                                </p>
                              ) : (
                                <p>
                                  المحفوظ القديم أكثر من 5 أجزاء، لذلك ستقسم
                                  المراجعة على <strong>10 أيام فعلية</strong>{" "}
                                  (بمعدل {Math.ceil(oldPagesCount / 10)} صفحة
                                  يومياً) لتختم المراجعة كل أسبوعين.
                                </p>
                              )}
                              <p className="border-t border-amber-500/5 pt-1.5 text-[9px] text-[#1A2E1A]/70 dark:text-amber-400/70 leading-relaxed font-medium">
                                💡 <strong>تنبيه تلقائي:</strong> أثناء سير
                                الخطة، كلما أتممت حفظ جزء كامل (20 صفحة جديدة)،
                                سينضم تلقائياً إلى مهمة مراجعة المحفوظ القديم،
                                وسيُعاد تقسيم المراجعة على الأيام بناءً على ذلك
                                (5 أو 10 أيام فعلية) لضمان ربط وتثبيت الحفظ
                                الجديد بالقديم.
                              </p>
                            </>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="text-[10px] text-amber-500 text-center font-bold">
                        يرجى تحديد جزء أو سورة واحدة على الأقل!
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </>
    ) : (
          <>
            {/* الخطوة الثانية: تفاصيل الخطة ونطاق المراجعة لخطط المراجعة والتثبيت */}
            <div className="bg-white dark:bg-amber-950/10 p-5 sm:p-6 rounded-[24px] border border-amber-500/20 border-r-4 border-r-amber-500 shadow-sm space-y-5 transition-colors">
              <div className="flex items-center gap-3 border-b border-amber-500/10 pb-3">
                <span className="w-8 h-8 rounded-full bg-amber-500 text-black flex items-center justify-center font-bold text-sm">
                  ٢
                </span>
                <h3 className="font-extrabold text-[#1A2E1A] dark:text-amber-400 text-base font-rtl">
                  تفاصيل الخطة ونطاق المراجعة والتثبيت
                </h3>
              </div>

              {/* Review Plan Options */}
              <div className="space-y-6">
                {/* Review Mode Tabs: Custom (Default) vs Presets */}
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-150 dark:border-white/10 pb-3">
                    <div>
                      <label className="text-sm font-black text-[#1A2E1A] dark:text-[#D4AF37] flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-amber-500" />
                        تبويب خطة المراجعة والتثبيت:
                      </label>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400">
                        اختر بين الخطة المخصصة (إعداد يدوي حر) أو الخطة الجاهزة (نماذج معتمدة ومأثورة)
                      </p>
                    </div>
                    <span className="text-[11px] px-3 py-1 rounded-full font-bold self-start sm:self-auto bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20">
                      {reviewTab === "custom" ? "⚙️ الخطة المخصصة" : "🌟 الخطة الجاهزة"}
                    </span>
                  </div>

                  {/* Independent Top Tabs */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 bg-gray-100 dark:bg-black/30 rounded-2xl border border-gray-200/70 dark:border-white/5">
                    {/* Tab 1: Custom Plan */}
                    <button
                      type="button"
                      onClick={() => {
                        setReviewTab("custom");
                        setReviewPlanMode("custom");
                      }}
                      className={`py-3 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2.5 transition-all cursor-pointer ${
                        reviewTab === "custom"
                          ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20 dark:bg-emerald-600 dark:text-white"
                          : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-white/40 dark:hover:bg-white/5"
                      }`}
                    >
                      <Sliders className={`w-4 h-4 ${reviewTab === "custom" ? "text-white" : "text-gray-500 dark:text-gray-400"}`} />
                      <span>الخطة المخصصة</span>
                    </button>

                    {/* Tab 2: Preset Plans */}
                    <button
                      type="button"
                      onClick={() => {
                        setReviewTab("presets");
                        if (selectedPresetId === "fami_bi_shawq") {
                          setReviewPlanMode("fami_bi_shawq");
                        }
                      }}
                      className={`py-3 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2.5 transition-all cursor-pointer relative ${
                        reviewTab === "presets"
                          ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20 dark:bg-emerald-600 dark:text-white"
                          : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-white/40 dark:hover:bg-white/5"
                      }`}
                    >
                      <Sparkles className={`w-4 h-4 ${reviewTab === "presets" ? "text-amber-200" : "text-amber-500"}`} />
                      <span>الخطة الجاهزة</span>
                    </button>
                  </div>
                </div>

                {reviewTab === "presets" ? (
                  /* Presets Independent Tab View */
                  <div className="space-y-6 pt-1">
                    {/* Category Filter Pills */}
                    <div className="flex flex-wrap items-center gap-1.5 p-1 bg-gray-50 dark:bg-white/5 rounded-2xl border border-gray-150 dark:border-white/5">
                      <button
                        type="button"
                        onClick={() => setPresetCategory("all")}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          presetCategory === "all"
                            ? "bg-emerald-600 text-white shadow-sm"
                            : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"
                        }`}
                      >
                        جميع الخطط الجاهزة (٩)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPresetCategory("khatmah")}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                          presetCategory === "khatmah"
                            ? "bg-emerald-600 text-white shadow-sm"
                            : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"
                        }`}
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>خطط الختم والمراجعة الدورية (٥)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPresetCategory("deep_fixation")}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                          presetCategory === "deep_fixation"
                            ? "bg-emerald-600 text-white shadow-sm"
                            : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"
                        }`}
                      >
                        <Shield className="w-3.5 h-3.5" />
                        <span>خطط التثبيت العميق والإتقان (٤)</span>
                      </button>
                    </div>

                    {/* Presets Cards Grid (Mobile-friendly) */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-extrabold text-[#1A2E1A] dark:text-[#D4AF37] block">
                          اختر إحدى الخطط الجاهزة المعتمدة:
                        </label>
                        <span className="text-[10px] text-gray-400 dark:text-gray-500 font-medium">
                          انقر على أي بطاقة لاختيارها وضبط تفاصيلها
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {PRESET_PLANS.filter(
                          (p) => presetCategory === "all" || p.category === presetCategory
                        ).map((preset) => {
                          const isSelected = selectedPresetId === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => {
                                setSelectedPresetId(preset.id);
                                if (preset.id === "fami_bi_shawq") {
                                  setReviewPlanMode("fami_bi_shawq");
                                  setFamiStartDay(0);
                                } else {
                                  setReviewPlanMode("custom");
                                }
                                if (
                                  !planName ||
                                  planName === "خطة مراجعة" ||
                                  planName.startsWith("خطة مراجعة") ||
                                  planName.startsWith("خطة")
                                ) {
                                  setPlanName(preset.title);
                                }
                              }}
                              className={`p-4 rounded-2xl border-2 text-right transition-all relative flex flex-col justify-between cursor-pointer ${
                                isSelected
                                  ? "border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/25 shadow-md ring-2 ring-emerald-500/20"
                                  : "border-gray-200 dark:border-white/10 bg-white dark:bg-white/5 hover:border-emerald-300 dark:hover:border-emerald-700/50"
                              }`}
                            >
                              {isSelected && (
                                <span className="absolute top-3 left-3 w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold shadow-sm">
                                  ✓
                                </span>
                              )}
                              <div className="space-y-2">
                                <div className="flex flex-wrap items-center gap-1.5 pr-0.5">
                                  <span className="text-[9px] font-extrabold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300">
                                    {preset.tag}
                                  </span>
                                  <span className="text-[9px] font-bold px-2 py-0.5 rounded-md bg-emerald-600/15 text-emerald-800 dark:text-emerald-300">
                                    {preset.badge}
                                  </span>
                                </div>
                                <h4 className="text-sm font-black text-[#1A2E1A] dark:text-white leading-snug">
                                  {preset.title}
                                </h4>
                                <p className="text-[11px] text-gray-600 dark:text-gray-300 leading-relaxed font-medium">
                                  {preset.shortDesc}
                                </p>
                              </div>

                              <div className="mt-3 pt-2.5 border-t border-gray-150 dark:border-white/10 space-y-1 text-[10px]">
                                <div className="flex justify-between text-gray-500 dark:text-gray-400">
                                  <span>الورد:</span>
                                  <span className="font-bold text-[#1A2E1A] dark:text-white">{preset.dailyPace}</span>
                                </div>
                                <div className="flex justify-between text-gray-500 dark:text-gray-400">
                                  <span>التكرار:</span>
                                  <span className="font-bold text-emerald-700 dark:text-emerald-400">{preset.repetitionText}</span>
                                </div>
                              </div>

                              {isSelected && (
                                <div className="mt-2.5 pt-1.5 text-center text-[10px] font-extrabold text-emerald-700 dark:text-emerald-400 bg-emerald-100/70 dark:bg-emerald-900/40 py-1 rounded-lg">
                                  ✓ الخطة المحددة حالياً
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Selected Preset Detailed Configuration Panel */}
                    {selectedPresetId === "fami_bi_shawq" ? (
                      /* Fami Bi-Shawq Options Box */
                      <div className="space-y-5 p-4 sm:p-5 bg-gradient-to-br from-emerald-50/80 to-amber-50/40 dark:from-emerald-950/30 dark:to-amber-950/20 rounded-2xl border border-emerald-500/30 shadow-sm">
                        <div className="flex items-center justify-between border-b border-emerald-500/20 pb-3">
                          <div className="flex items-center gap-2">
                            <span className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-black text-sm">
                              ف
                            </span>
                            <div>
                              <h4 className="text-sm font-black text-emerald-900 dark:text-emerald-300">
                                إعدادات خطة «فَمِي بِشَوْقٍ» المأثورة
                              </h4>
                              <p className="text-[11px] text-gray-600 dark:text-gray-400">
                                تحزيب الصحابة لختم القرآن كل ٧ أيام (مرة واحدة لكل قسيم بدون تكرار يومي)
                              </p>
                            </div>
                          </div>
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-600 text-white shrink-0">
                            ختم أسبوعي
                          </span>
                        </div>

                        {/* Hadith Quote */}
                        <div className="p-3.5 bg-white/80 dark:bg-black/30 rounded-xl border border-emerald-500/20 space-y-1.5">
                          <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold text-xs">
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>عن أوس بن حذيفة الثقفي رضي الله عنه:</span>
                          </div>
                          <blockquote className="text-xs text-gray-700 dark:text-gray-200 leading-relaxed italic pr-2 border-r-2 border-emerald-600">
                            سألتُ أصحابَ رسولِ اللهِ ﷺ كيفَ يُحزِّبونَ القُرآنَ؟ قالوا: «ثلاثٌ، وخمسٌ، وسبعٌ، وتسعٌ، وإحدى عشْرةَ، وثلاثَ عشْرةَ، وحزْبُ المفَصَّلِ مِنْ (ق) حتَّى يختِمَ».
                          </blockquote>
                          <p className="text-[10px] text-gray-500 dark:text-gray-400">
                            رمزها الحفاظ في كلمة <strong className="text-emerald-700 dark:text-emerald-400">«فَمِي بِشَوْقٍ»</strong>: (ف: الفاتحة، م: المائدة، ي: يونس، ب: بني إسرائيل، ش: الشعراء، و: والصافات، ق: سورة ق إلى الناس).
                          </p>
                        </div>

                        {/* 7 Days Breakdown Cards (Informative, starting from Al-Fatihah) */}
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-bold text-[#1A2E1A] dark:text-[#D4AF37] block">
                              أحزاب «فَمِي بِشَوْقٍ» السبعة (تبدأ دائماً من سورة الفاتحة):
                            </label>
                            <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold">
                              الختمة الأسبوعية الثابتة
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2">
                            {FAMI_BI_SHAWQ_DAYS.map((day) => {
                              return (
                                <div
                                  key={day.dayIndex}
                                  className="p-3 rounded-xl border border-emerald-500/20 bg-white/80 dark:bg-white/5 text-right flex flex-col justify-between shadow-xs"
                                >
                                  <div className="space-y-1.5">
                                    <div className="flex items-center justify-between">
                                      <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white font-black text-xs flex items-center justify-center shadow-xs">
                                        {day.letter}
                                      </span>
                                      <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400">
                                        اليوم {day.dayIndex + 1}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-xs font-bold text-[#1A2E1A] dark:text-white block">
                                        {day.name}
                                      </span>
                                      <span className="text-[9px] text-emerald-700 dark:text-emerald-400 font-medium block">
                                        {day.surahsCount}
                                      </span>
                                    </div>
                                    <p className="text-[9px] text-gray-500 dark:text-gray-400 leading-tight">
                                      {day.startSurah} إلى {day.endSurah}
                                    </p>
                                  </div>

                                  <div className="mt-2.5 pt-2 border-t border-gray-100 dark:border-white/5 flex items-center justify-between text-[9px] text-gray-400 dark:text-gray-500 font-mono">
                                    <span>ص {day.startPage}-{day.endPage}</span>
                                    <span>{day.pageCount} ص</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    ) : selectedPresetId === "khatm_10_days" ||
                      selectedPresetId === "khatm_6_days" ||
                      selectedPresetId === "khatm_15_days" ||
                      selectedPresetId === "khatm_30_days" ? (
                      /* Khatmah Cycles Options Box */
                      <div className="space-y-5 p-4 sm:p-5 bg-gradient-to-br from-blue-50/80 to-emerald-50/40 dark:from-blue-950/30 dark:to-emerald-950/20 rounded-2xl border border-blue-500/30 shadow-sm">
                        <div className="flex items-center justify-between border-b border-blue-500/20 pb-3">
                          <div className="flex items-center gap-2">
                            <span className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center font-black text-sm">
                              <BookOpen className="w-4 h-4" />
                            </span>
                            <div>
                              <h4 className="text-sm font-black text-blue-900 dark:text-blue-300">
                                إعدادات {PRESET_PLANS.find((p) => p.id === selectedPresetId)?.title}
                              </h4>
                              <p className="text-[11px] text-gray-600 dark:text-gray-400">
                                {PRESET_PLANS.find((p) => p.id === selectedPresetId)?.shortDesc}
                              </p>
                            </div>
                          </div>
                          <span className="text-[10px] px-2.5 py-0.5 rounded-full font-bold bg-blue-600 text-white shrink-0">
                            {PRESET_PLANS.find((p) => p.id === selectedPresetId)?.badge}
                          </span>
                        </div>

                        <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed bg-white/70 dark:bg-black/30 p-3 rounded-xl border border-blue-500/15">
                          {PRESET_PLANS.find((p) => p.id === selectedPresetId)?.fullDesc}
                        </p>

                        {/* Starting Juz Control */}
                        <div>
                          {/* Starting Juz Selector */}
                          <div className="p-3.5 bg-white dark:bg-[#1A1A1A] rounded-xl border border-blue-500/20 space-y-2.5 shadow-sm">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                              <div>
                                <label className="text-xs font-bold text-[#1A2E1A] dark:text-[#D4AF37] block">
                                  بدء الخطة من أي جزء:
                                </label>
                                <p className="text-[10px] text-gray-500 dark:text-gray-400">
                                  اختر الجزء الذي ترغب في انطلاق الورد الأول منه
                                </p>
                              </div>
                              <div className="text-[11px] text-blue-700 dark:text-blue-400 font-bold flex items-center gap-1.5 self-start sm:self-auto">
                                <Check className="w-3.5 h-3.5 shrink-0" />
                                <span>قراءة الورد اليومي مرة واحدة بدون تكرار يومي</span>
                              </div>
                            </div>

                            <select
                              value={presetStartJuz}
                              onChange={(e) => setPresetStartJuz(Number(e.target.value))}
                              className="w-full py-2.5 px-3 bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl text-xs font-bold text-[#1A2E1A] dark:text-[#D4AF37] focus:ring-2 focus:ring-blue-500/40 outline-none transition-all shadow-sm cursor-pointer"
                            >
                              {Array.from({ length: 30 }, (_, i) => i + 1).map((juzNo) => (
                                <option key={juzNo} value={juzNo}>
                                  {JUZ_NAMES[juzNo] || `الجزء ${juzNo}`} (ص {JUZ_PAGES[juzNo]?.start || 1})
                                </option>
                              ))}
                            </select>

                            <div className="text-[10px] text-gray-500 dark:text-gray-400 font-medium">
                              💡 تبدأ الخطة من هذا الجزء ثم تستمر بالترتيب وتدور تلقائياً بعد ختم الـ 30 جزءاً
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      /* Deep Fixation Plans Options Box */
                      <div className="space-y-5 p-4 sm:p-5 bg-gradient-to-br from-purple-50/80 to-amber-50/40 dark:from-purple-950/30 dark:to-amber-950/20 rounded-2xl border border-purple-500/30 shadow-sm">
                        <div className="flex items-center justify-between border-b border-purple-500/20 pb-3">
                          <div className="flex items-center gap-2">
                            <span className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center font-black text-sm">
                              <Shield className="w-4 h-4" />
                            </span>
                            <div>
                              <h4 className="text-sm font-black text-purple-900 dark:text-purple-300">
                                إعدادات {PRESET_PLANS.find((p) => p.id === selectedPresetId)?.title}
                              </h4>
                              <p className="text-[11px] text-gray-600 dark:text-gray-400">
                                {PRESET_PLANS.find((p) => p.id === selectedPresetId)?.shortDesc}
                              </p>
                            </div>
                          </div>
                          <span className="text-[10px] px-2.5 py-0.5 rounded-full font-bold bg-purple-600 text-white shrink-0">
                            {PRESET_PLANS.find((p) => p.id === selectedPresetId)?.badge}
                          </span>
                        </div>

                        <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed bg-white/70 dark:bg-black/30 p-3 rounded-xl border border-purple-500/15">
                          {PRESET_PLANS.find((p) => p.id === selectedPresetId)?.fullDesc}
                        </p>

                        {/* Starting Juz & Repetitions Controls */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          {/* Starting Juz Selector */}
                          {selectedPresetId !== "mufassal_fixation" && (
                            <div className="p-3.5 bg-white dark:bg-[#1A1A1A] rounded-xl border border-purple-500/20 space-y-2 shadow-sm">
                              <label className="text-xs font-bold text-[#1A2E1A] dark:text-[#D4AF37] block">
                                بدء التثبيت من أي جزء:
                              </label>
                              <select
                                value={presetStartJuz}
                                onChange={(e) => setPresetStartJuz(Number(e.target.value))}
                                className="w-full py-2 px-2.5 bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl text-xs font-bold text-[#1A2E1A] dark:text-[#D4AF37] focus:ring-2 focus:ring-purple-500/40 outline-none transition-all shadow-sm cursor-pointer"
                              >
                                {Array.from({ length: 30 }, (_, i) => i + 1).map((juzNo) => (
                                  <option key={juzNo} value={juzNo}>
                                    {JUZ_NAMES[juzNo] || `الجزء ${juzNo}`}
                                  </option>
                                ))}
                              </select>
                              <span className="text-[10px] text-gray-400 block">نقطة انطلاق التثبيت العميق</span>
                            </div>
                          )}

                          {/* Repetitions Selector */}
                          <div className={`p-3.5 bg-white dark:bg-[#1A1A1A] rounded-xl border border-purple-500/20 space-y-2 shadow-sm ${selectedPresetId === "mufassal_fixation" ? "sm:col-span-2" : ""}`}>
                            <label className="text-xs font-bold text-[#1A2E1A] dark:text-[#D4AF37] block">
                              عدد مرات تكرار التثبيت:
                            </label>
                            <div className="flex items-center gap-1.5">
                              {[3, 4, 5, 7].map((count) => (
                                <button
                                  key={count}
                                  type="button"
                                  onClick={() => setPresetRepetitions(count)}
                                  className={`flex-1 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                                    presetRepetitions === count
                                      ? "bg-purple-600 text-white shadow-sm"
                                      : "bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-gray-400 hover:bg-gray-200"
                                  }`}
                                >
                                  {count}×
                                </button>
                              ))}
                            </div>
                            <span className="text-[10px] text-purple-700 dark:text-purple-400 font-bold block">
                              تكرار الورد {presetRepetitions} مرات لترسيخه
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  /* Custom Review View (الخطة المخصصة - الافتراضي) */
                  <>
                {/* Review and Consolidation Scope Selector Dashboard */}
                <div className="p-4 bg-gray-50 dark:bg-white/5 rounded-2xl space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#1A2E1A] dark:text-[#D4AF37]">
                        نطاق خطة المراجعة والتثبيت
                      </h3>
                      <p className="text-[10px] text-gray-400 dark:text-gray-500">
                        اختر مراجعة المصحف كاملاً، تحديد أجزاء وسور، أو مراجعة
                        نطاق صفحات محددة
                      </p>
                    </div>
                    <div className="flex bg-gray-200/50 dark:bg-black/20 p-1 rounded-xl shrink-0 self-start sm:self-auto gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setReviewRangeMode("full");
                          setIsSpecificReview(false);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          reviewRangeMode === "full"
                            ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                            : "text-gray-400"
                        }`}
                      >
                        المصحف كاملاً
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewRangeMode("specific");
                          setIsSpecificReview(true);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          reviewRangeMode === "specific"
                            ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                            : "text-gray-400"
                        }`}
                      >
                        أجزاء وسور
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewRangeMode("custom_pages");
                          setIsSpecificReview(true);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          reviewRangeMode === "custom_pages"
                            ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                            : "text-gray-400"
                        }`}
                      >
                        نطاق صفحات
                      </button>
                    </div>
                  </div>

                  {reviewRangeMode === "full" && (
                    <div className="pt-3 border-t border-gray-100 dark:border-white/5 space-y-3">
                      <div>
                        <label className="text-xs font-bold text-[#1A2E1A] dark:text-[#D4AF37] block">
                          من أي جزء تكون بداية المراجعة؟
                        </label>
                        <p className="text-[10px] text-gray-400 dark:text-gray-500 mb-2">
                          يمكنك اختيار الجزء الذي تبدأ منه المراجعة للـمصحف كاملاً (مثال: البدء من الجزء 16 ثم من 1 إلى 15)
                        </p>
                      </div>
                      <div className="grid grid-cols-10 gap-1">
                        {Array.from({ length: 30 }, (_, i) => i + 1).map((juzNo) => {
                          const isSelected = reviewStartJuz === juzNo;
                          return (
                            <button
                              key={juzNo}
                              type="button"
                              onClick={() => setReviewStartJuz(juzNo)}
                              className={`h-8 rounded-lg text-xs font-bold transition-all flex items-center justify-center ${
                                isSelected
                                  ? "bg-[#1A2E1A] dark:bg-[#D4AF37] text-white dark:text-[#1A1A1A] scale-105 shadow"
                                  : "bg-white dark:bg-[#2C2C2C] text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"
                              }`}
                            >
                              {juzNo}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {isSpecificReview && (
                    <div className="pt-2 space-y-4 border-t border-gray-200/50 dark:border-white/5">
                      {reviewRangeMode === "custom_pages" ? (
                        <div className="space-y-3">
                          <label className="text-xs font-bold text-gray-400 dark:text-gray-500 block">
                            حدد نطاق الصفحات المطلوب مراجعتها وتثبيتها:
                          </label>
                          <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                              <label className="text-xs font-bold text-gray-400 dark:text-gray-500">
                                من صفحة
                              </label>
                              <input
                                type="number"
                                onFocus={(e) => e.target.select()}
                                min={1}
                                max={604}
                                value={reviewStartPage}
                                onChange={(e) => {
                                  const val = Math.min(
                                    604,
                                    Math.max(1, parseInt(e.target.value) || 1),
                                  );
                                  setReviewStartPage(val);
                                }}
                                className="w-full bg-white dark:bg-white/5 dark:text-white border border-gray-100 dark:border-white/5 rounded-2xl px-4 py-3 text-sm focus:ring-2 focus:ring-[#D4AF37] transition-all"
                              />
                            </div>
                            <div className="space-y-2">
                              <label className="text-xs font-bold text-gray-400 dark:text-gray-500">
                                إلى صفحة
                              </label>
                              <input
                                type="number"
                                onFocus={(e) => e.target.select()}
                                min={1}
                                max={604}
                                value={reviewEndPage}
                                onChange={(e) => {
                                  const val = Math.min(
                                    604,
                                    Math.max(1, parseInt(e.target.value) || 1),
                                  );
                                  setReviewEndPage(val);
                                }}
                                className="w-full bg-white dark:bg-white/5 dark:text-white border border-gray-100 dark:border-white/5 rounded-2xl px-4 py-3 text-sm focus:ring-2 focus:ring-[#D4AF37] transition-all"
                              />
                            </div>
                          </div>
                        </div>
                      ) : (
                        <>
                          {/* Selector Tabs for review specific items */}
                          <div className="flex p-0.5 bg-gray-200/30 dark:bg-black/10 rounded-lg">
                            <button
                              type="button"
                              onClick={() => setSpecificReviewType("juz")}
                              className={`flex-1 py-1 rounded-md text-xs font-bold transition-all ${
                                specificReviewType === "juz"
                                  ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                                  : "text-gray-400"
                              }`}
                            >
                              المراجعة بالأجزاء
                            </button>
                            <button
                              type="button"
                              onClick={() => setSpecificReviewType("surah")}
                              className={`flex-1 py-1 rounded-md text-xs font-bold transition-all ${
                                specificReviewType === "surah"
                                  ? "bg-emerald-600 text-white shadow-md dark:bg-emerald-600 dark:text-white"
                                  : "text-gray-400"
                              }`}
                            >
                              المراجعة بالسور
                            </button>
                          </div>

                          {/* Selection Widgets */}
                          {specificReviewType === "juz" ? (
                            <div className="space-y-2">
                              <label className="text-[10px] text-gray-400 dark:text-gray-500 font-bold block">
                                اضغط لتحديد الأجزاء المطلوب مراجعتها وتثبيتها:
                              </label>
                              <div className="grid grid-cols-6 gap-1.5">
                                {Array.from(
                                  { length: 30 },
                                  (_, i) => i + 1,
                                ).map((n) => {
                                  const isSelected =
                                    selectedReviewJuzs.includes(n);
                                  return (
                                    <button
                                      key={n}
                                      type="button"
                                      onClick={() => toggleReviewJuz(n)}
                                      className={`py-1.5 rounded-lg text-xs font-bold transition-all ${
                                        isSelected
                                          ? "bg-[#1A2E1A] dark:bg-[#D4AF37] text-white dark:text-[#1A1A1A] shadow-sm"
                                          : "bg-white dark:bg-white/5 text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"
                                      }`}
                                    >
                                      {n}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-3">
                              <div className="relative">
                                <Search className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                                <input
                                  type="text"
                                  placeholder="ابحث عن سورة لتثبيتها..."
                                  value={reviewSurahSearch}
                                  onChange={(e) =>
                                    setReviewSurahSearch(e.target.value)
                                  }
                                  className="w-full pl-3 pr-8 py-1.5 rounded-lg bg-white dark:bg-white/5 text-xs border border-gray-100 dark:border-white/5 focus:outline-none focus:border-[#D4AF37]"
                                />
                              </div>
                              <div className="grid grid-cols-3 gap-1.5 max-h-36 overflow-y-auto custom-scrollbar p-1">
                                {SURAH_METADATAList.filter((s) =>
                                  s.name.includes(reviewSurahSearch),
                                ).map((s) => {
                                  const isSelected =
                                    selectedReviewSurahs.includes(s.name);
                                  return (
                                    <button
                                      key={s.name}
                                      type="button"
                                      onClick={() => toggleReviewSurah(s.name)}
                                      className={`py-1 text-[11px] font-bold rounded-lg transition-all text-center border truncate ${
                                        isSelected
                                          ? "bg-[#1A2E1A] border-[#1A2E1A] text-white dark:bg-[#D4AF37] dark:border-[#D4AF37] dark:text-[#1A1A1A]"
                                          : "bg-white dark:bg-white/5 border-gray-50 dark:border-white/5 text-gray-500 hover:bg-gray-100 dark:hover:bg-white/10"
                                      }`}
                                    >
                                      {s.name}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </>
                      )}

                      {/* Specific Review Pages stats */}
                      {getCombinedReviewPages().length > 0 ? (
                        <div className="bg-amber-500/10 dark:bg-amber-500/5 p-3 rounded-xl border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 flex justify-between font-bold">
                          <span>إجمالي صفحات التثبيت والمراجعة المحددة:</span>
                          <span>
                            {getCombinedReviewPages().length} صفحة (
                            {(getCombinedReviewPages().length / 20).toFixed(1)}{" "}
                            جزء)
                          </span>
                        </div>
                      ) : (
                        <p className="text-[10px] text-amber-500 dark:text-amber-400 text-center font-bold">
                          يرجى تحديد جزء أو سورة واحدة على الأقل أو نطاق صفحات!
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <label className="text-sm font-bold block dark:text-white">
                    مقدار المراجعة اليومية
                  </label>

                  {/* Selector for Juz vs Quarter Hizb vs Pages */}
                  <div className="flex bg-gray-100 dark:bg-white/5 p-1 rounded-xl w-full max-w-md gap-1 border border-gray-200 dark:border-white/5 shadow-sm">
                    <button
                      type="button"
                      onClick={() => setReviewAmountType("juz")}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        reviewAmountType === "juz"
                          ? "bg-[#1A2E1A] dark:bg-[#D4AF37] text-white dark:text-[#1A1A1A] shadow-sm"
                          : "text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300"
                      }`}
                    >
                      الأجزاء
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewAmountType("quarter_hizb")}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        reviewAmountType === "quarter_hizb"
                          ? "bg-[#1A2E1A] dark:bg-[#D4AF37] text-white dark:text-[#1A1A1A] shadow-sm"
                          : "text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300"
                      }`}
                    >
                      ربع حزب
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewAmountType("pages")}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        reviewAmountType === "pages"
                          ? "bg-[#1A2E1A] dark:bg-[#D4AF37] text-white dark:text-[#1A1A1A] shadow-sm"
                          : "text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300"
                      }`}
                    >
                      الصفحات
                    </button>
                  </div>

                  {reviewAmountType === "juz" ? (
                    <div className="space-y-2">
                      <span className="text-xs text-gray-400 dark:text-gray-500 block font-medium">
                        اختر عدد الأجزاء اليومية للمراجعة:
                      </span>
                      <div className="grid grid-cols-6 gap-2">
                        {[1, 2, 3, 4, 5, 6].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setReviewJuzAmount(n)}
                            className={`py-2 rounded-xl text-sm font-bold transition-all ${
                              reviewJuzAmount === n
                                ? "bg-[#1A2E1A] dark:bg-[#D4AF37] text-white dark:text-[#1A1A1A]"
                                : "bg-gray-50 dark:bg-white/5 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : reviewAmountType === "quarter_hizb" ? (
                    <div className="space-y-2.5">
                      <span className="text-xs text-gray-400 dark:text-gray-500 block font-medium">
                        اختر عدد أرباع الحزب اليومية للمراجعة:
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {[1, 2, 3, 4].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setReviewQuarterHizbAmount(n)}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                              reviewQuarterHizbAmount === n
                                ? "bg-[#1A2E1A] dark:bg-[#D4AF37] text-white dark:text-[#1A1A1A] shadow-sm"
                                : "bg-gray-50 dark:bg-white/5 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"
                            }`}
                          >
                            {n === 1 ? "ربع حزب (1)" : n === 2 ? "ربعان (نصف حزب)" : n === 4 ? "4 أرباع (حزب)" : `${n} أرباع`}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-3 bg-gray-50 dark:bg-white/5 p-2 rounded-2xl w-fit border border-gray-100 dark:border-white/5 shadow-inner">
                        <button
                          type="button"
                          onClick={() =>
                            setReviewQuarterHizbAmount(Math.max(1, reviewQuarterHizbAmount - 1))
                          }
                          className="w-9 h-9 rounded-full bg-white dark:bg-[#2C2C2C] border border-gray-150 dark:border-none shadow flex items-center justify-center text-[#1A2E1A] dark:text-white active:scale-95 text-lg font-bold"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min="1"
                          max="40"
                          value={reviewQuarterHizbAmount}
                          onChange={(e) =>
                            setReviewQuarterHizbAmount(
                              Math.min(40, Math.max(1, parseInt(e.target.value) || 1)),
                            )
                          }
                          onFocus={(e) => e.target.select()}
                          className="text-lg font-bold text-[#1A2E1A] dark:text-white w-12 text-center bg-transparent border-none p-0 focus:ring-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none font-mono"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setReviewQuarterHizbAmount(Math.min(40, reviewQuarterHizbAmount + 1))
                          }
                          className="w-9 h-9 rounded-full bg-white dark:bg-[#2C2C2C] border border-gray-150 dark:border-none shadow flex items-center justify-center text-[#1A2E1A] dark:text-white active:scale-95 text-lg font-bold"
                        >
                          +
                        </button>
                        <span className="text-xs font-bold text-gray-500 dark:text-gray-400 px-1">
                          ربع حزب يومياً (≈ {reviewQuarterHizbAmount * 2.5} صفحة)
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <span className="text-xs text-gray-400 dark:text-gray-500 block font-medium">
                        حدد عدد الصفحات اليومية للمراجعة:
                      </span>
                      <div className="flex items-center gap-3 bg-gray-50 dark:bg-white/5 p-2 rounded-2xl w-fit border border-gray-100 dark:border-white/5 shadow-inner">
                        <button
                          type="button"
                          onClick={() =>
                            setReviewPageAmount(
                              Math.max(1, reviewPageAmount - 1),
                            )
                          }
                          className="w-10 h-10 rounded-full bg-white dark:bg-[#2C2C2C] border border-gray-150 dark:border-none shadow flex items-center justify-center text-[#1A2E1A] dark:text-white active:scale-95 text-lg font-bold"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min="1"
                          max="604"
                          value={reviewPageAmount}
                          onChange={(e) =>
                            setReviewPageAmount(
                              Math.min(
                                604,
                                Math.max(1, parseInt(e.target.value) || 1),
                              ),
                            )
                          }
                          onFocus={(e) => e.target.select()}
                          className="text-xl font-bold text-[#1A2E1A] dark:text-white w-14 text-center bg-transparent border-none p-0 focus:ring-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none font-mono"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setReviewPageAmount(
                              Math.min(604, reviewPageAmount + 1),
                            )
                          }
                          className="w-10 h-10 rounded-full bg-white dark:bg-[#2C2C2C] border border-gray-150 dark:border-none shadow flex items-center justify-center text-[#1A2E1A] dark:text-white active:scale-95 text-lg font-bold"
                        >
                          +
                        </button>
                        <span className="text-xs text-[#1A2E1A] dark:text-gray-300 font-bold px-2">
                          صفحة يومياً
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Additional Review Tracks section */}
                <div className="space-y-4 pt-4 border-t border-gray-100 dark:border-white/5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold dark:text-white">
                        مسارات المراجعة الإضافية
                      </h4>
                      <p className="text-[11px] text-gray-400 dark:text-gray-500">
                        يمكنك إضافة مسارات مراجعة موازية تبدأ من أجزاء أو مواضع أخرى لتسير معاً
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={addTrack}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1A2E1A] dark:bg-[#D4AF37] hover:bg-[#2b4c2b] dark:hover:bg-[#e5be49] text-white dark:text-[#1A1A1A] rounded-xl text-xs font-bold shadow-sm transition-all active:scale-95"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      إضافة مسار جديد
                    </button>
                  </div>

                  {reviewTracks.length > 0 ? (
                    <div className="space-y-4">
                      {reviewTracks.map((track, idx) => (
                        <div
                          key={track.id}
                          className="p-4 rounded-2xl border border-gray-150 dark:border-white/10 bg-white/50 dark:bg-white/5 shadow-sm space-y-4 relative"
                        >
                          {/* Track Title / Delete */}
                          <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-white/5">
                            <span className="text-xs font-extrabold text-[#1A2E1A] dark:text-[#D4AF37]">
                              مسار مراجعة إضافي #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeTrack(track.id)}
                              className="p-1 text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-all"
                              title="حذف هذا المسار"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          {/* Range selection mode */}
                          <div className="space-y-2">
                            <span className="text-xs text-gray-400 dark:text-gray-500 font-medium block">
                              نطاق مراجعة هذا المسار:
                            </span>
                            <div className="flex flex-wrap gap-2">
                              {[
                                { id: "full", label: "كامل المصحف" },
                                { id: "specific", label: "أجزاء محددة" },
                                { id: "custom_pages", label: "صفحات معينة" },
                              ].map((option) => (
                                <button
                                  key={option.id}
                                  type="button"
                                  onClick={() =>
                                    updateTrack(track.id, {
                                      reviewRangeMode: option.id as any,
                                      selectedReviewJuzs: [],
                                    })
                                  }
                                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                                    track.reviewRangeMode === option.id
                                      ? "bg-[#1A2E1A] dark:bg-[#D4AF37] text-white dark:text-[#1A1A1A] shadow-sm"
                                      : "bg-gray-50 dark:bg-white/5 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"
                                  }`}
                                >
                                  {option.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* If full Quran starting Juz option */}
                          {track.reviewRangeMode === "full" && (
                            <div className="space-y-2 p-3 bg-gray-50 dark:bg-white/5 rounded-2xl">
                              <span className="text-[11px] font-bold text-gray-400 dark:text-gray-500 block">
                                بداية المراجعة من أي جزء في هذا المسار؟
                              </span>
                              <div className="grid grid-cols-10 gap-1">
                                {Array.from({ length: 30 }, (_, i) => i + 1).map((juzNo) => {
                                  const isSelected = (track.startJuz || 1) === juzNo;
                                  return (
                                    <button
                                      key={juzNo}
                                      type="button"
                                      onClick={() =>
                                        updateTrack(track.id, {
                                          startJuz: juzNo,
                                        })
                                      }
                                      className={`h-8 rounded-lg text-xs font-bold transition-all flex items-center justify-center ${
                                        isSelected
                                          ? "bg-[#1A2E1A] dark:bg-[#D4AF37] text-white dark:text-[#1A1A1A] scale-105 shadow"
                                          : "bg-white dark:bg-[#2C2C2C] text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"
                                      }`}
                                    >
                                      {juzNo}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* If custom pages */}
                          {track.reviewRangeMode === "custom_pages" && (
                            <div className="grid grid-cols-2 gap-3 p-3 bg-gray-50 dark:bg-white/5 rounded-2xl">
                              <div className="space-y-1">
                                <span className="text-[10px] font-bold text-gray-400 block">
                                  من صفحة
                                </span>
                                <input
                                  type="number"
                                  min="1"
                                  max="604"
                                  value={track.reviewStartPage || 1}
                                  onChange={(e) =>
                                    updateTrack(track.id, {
                                      reviewStartPage: Math.max(
                                        1,
                                        Math.min(604, parseInt(e.target.value) || 1),
                                      ),
                                    })
                                  }
                                  className="w-full bg-white dark:bg-[#2C2C2C] border border-gray-200 dark:border-none p-2 rounded-xl text-sm font-bold dark:text-white"
                                />
                              </div>
                              <div className="space-y-1">
                                <span className="text-[10px] font-bold text-gray-400 block">
                                  إلى صفحة
                                </span>
                                <input
                                  type="number"
                                  min="1"
                                  max="604"
                                  value={track.reviewEndPage || 604}
                                  onChange={(e) =>
                                    updateTrack(track.id, {
                                      reviewEndPage: Math.max(
                                        1,
                                        Math.min(604, parseInt(e.target.value) || 604),
                                      ),
                                    })
                                  }
                                  className="w-full bg-white dark:bg-[#2C2C2C] border border-gray-200 dark:border-none p-2 rounded-xl text-sm font-bold dark:text-white"
                                />
                              </div>
                            </div>
                          )}

                          {/* If specific parts */}
                          {track.reviewRangeMode === "specific" && (
                            <div className="space-y-3">
                              {/* Selector Tabs for review specific items */}
                              <div className="flex p-0.5 bg-gray-200/30 dark:bg-black/10 rounded-lg">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateTrack(track.id, {
                                      specificReviewType: "juz",
                                    })
                                  }
                                  className={`flex-1 py-1 rounded-md text-xs font-bold transition-all ${
                                    (track.specificReviewType || "juz") === "juz"
                                      ? "bg-white dark:bg-[#2C2C2C] text-[#1A2E1A] dark:text-[#D4AF37] shadow-sm"
                                      : "text-gray-400 hover:text-gray-600"
                                  }`}
                                >
                                  المراجعة بالأجزاء
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateTrack(track.id, {
                                      specificReviewType: "surah",
                                    })
                                  }
                                  className={`flex-1 py-1 rounded-md text-xs font-bold transition-all ${
                                    (track.specificReviewType || "juz") === "surah"
                                      ? "bg-white dark:bg-[#2C2C2C] text-[#1A2E1A] dark:text-[#D4AF37] shadow-sm"
                                      : "text-gray-400 hover:text-gray-600"
                                  }`}
                                >
                                  المراجعة بالسور
                                </button>
                              </div>

                              {(track.specificReviewType || "juz") === "juz" ? (
                                <div className="space-y-2 p-3 bg-gray-50 dark:bg-white/5 rounded-2xl">
                                  <span className="text-[11px] text-gray-400 dark:text-gray-500 font-bold block">
                                    اضغط لتحديد الأجزاء المطلوبة للمراجعة في هذا المسار:
                                  </span>
                                  <div className="grid grid-cols-10 gap-1">
                                    {Array.from({ length: 30 }, (_, i) => i + 1).map((juzNo) => {
                                      const isSelected = track.selectedReviewJuzs?.includes(juzNo);
                                      return (
                                        <button
                                          key={juzNo}
                                          type="button"
                                          onClick={() => {
                                            const currentSelected = track.selectedReviewJuzs || [];
                                            const nextSelected = isSelected
                                              ? currentSelected.filter((j: number) => j !== juzNo)
                                              : [...currentSelected, juzNo];
                                            updateTrack(track.id, {
                                              selectedReviewJuzs: nextSelected,
                                            });
                                          }}
                                          className={`h-8 rounded-lg text-xs font-bold transition-all flex items-center justify-center ${
                                            isSelected
                                              ? "bg-[#1A2E1A] dark:bg-[#D4AF37] text-white dark:text-[#1A1A1A] scale-105 shadow"
                                              : "bg-white dark:bg-[#2C2C2C] text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"
                                          }`}
                                        >
                                          {juzNo}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              ) : (
                                <div className="space-y-3 p-3 bg-gray-50 dark:bg-white/5 rounded-2xl">
                                  <div className="relative">
                                    <Search className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                                    <input
                                      type="text"
                                      placeholder="ابحث عن سورة لتثبيتها..."
                                      value={track.surahSearch || ""}
                                      onChange={(e) =>
                                        updateTrack(track.id, {
                                          surahSearch: e.target.value,
                                        })
                                      }
                                      className="w-full pl-3 pr-8 py-1.5 rounded-lg bg-white dark:bg-white/5 text-xs border border-gray-100 dark:border-white/5 focus:outline-none focus:border-[#D4AF37]"
                                    />
                                  </div>
                                  <div className="grid grid-cols-3 gap-1.5 max-h-36 overflow-y-auto custom-scrollbar p-1">
                                    {SURAH_METADATAList.filter((s) =>
                                      s.name.includes(track.surahSearch || ""),
                                    ).map((s) => {
                                      const isSelected = (track.selectedReviewSurahs || []).includes(s.name);
                                      return (
                                        <button
                                          key={s.name}
                                          type="button"
                                          onClick={() => {
                                            const currentSelected = track.selectedReviewSurahs || [];
                                            const nextSelected = isSelected
                                              ? currentSelected.filter((n: string) => n !== s.name)
                                              : [...currentSelected, s.name];
                                            updateTrack(track.id, {
                                              selectedReviewSurahs: nextSelected,
                                            });
                                          }}
                                          className={`py-1 text-[11px] font-bold rounded-lg transition-all text-center border truncate ${
                                            isSelected
                                              ? "bg-[#1A2E1A] border-[#1A2E1A] text-white dark:bg-[#D4AF37] dark:border-[#D4AF37] dark:text-[#1A1A1A]"
                                              : "bg-white dark:bg-white/5 border-gray-50 dark:border-white/5 text-gray-500 hover:bg-gray-100 dark:hover:bg-white/10"
                                          }`}
                                        >
                                          {s.name}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Amount of daily review for this track */}
                          <div className="space-y-2 pt-2 border-t border-gray-100 dark:border-white/5">
                            <span className="text-xs text-gray-400 dark:text-gray-500 font-medium block">
                              مقدار المراجعة اليومية لهذا المسار:
                            </span>

                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  updateTrack(track.id, {
                                    reviewAmountType: "juz",
                                  })
                                }
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                                  track.reviewAmountType === "juz"
                                    ? "bg-gray-800 text-white dark:bg-[#D4AF37] dark:text-[#1A1A1A]"
                                    : "bg-gray-100 dark:bg-white/5 text-gray-400 hover:text-gray-600"
                                }`}
                              >
                                الأجزاء
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateTrack(track.id, {
                                    reviewAmountType: "quarter_hizb",
                                    reviewQuarterHizbAmount: track.reviewQuarterHizbAmount || 1,
                                  })
                                }
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                                  track.reviewAmountType === "quarter_hizb"
                                    ? "bg-gray-800 text-white dark:bg-[#D4AF37] dark:text-[#1A1A1A]"
                                    : "bg-gray-100 dark:bg-white/5 text-gray-400 hover:text-gray-600"
                                }`}
                              >
                                ربع حزب
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateTrack(track.id, {
                                    reviewAmountType: "pages",
                                  })
                                }
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                                  track.reviewAmountType === "pages"
                                    ? "bg-gray-800 text-white dark:bg-[#D4AF37] dark:text-[#1A1A1A]"
                                    : "bg-gray-100 dark:bg-white/5 text-gray-400 hover:text-gray-600"
                                }`}
                              >
                                الصفحات
                              </button>
                            </div>

                            {track.reviewAmountType === "juz" ? (
                              <div className="flex items-center gap-1.5 pt-1">
                                {[1, 2, 3, 4, 5, 6].map((num) => (
                                  <button
                                    key={num}
                                    type="button"
                                    onClick={() =>
                                      updateTrack(track.id, {
                                        reviewJuzAmount: num,
                                      })
                                    }
                                    className={`w-8 h-8 rounded-lg text-xs font-bold transition-all ${
                                      (track.reviewJuzAmount || 2) === num
                                        ? "bg-[#1A2E1A] dark:bg-[#D4AF37] text-white dark:text-[#1A1A1A]"
                                        : "bg-gray-50 dark:bg-white/5 text-gray-500 hover:bg-gray-100"
                                    }`}
                                  >
                                    {num}
                                  </button>
                                ))}
                                <span className="text-[11px] text-gray-400 dark:text-gray-500 mr-2">
                                  جزء يومياً
                                </span>
                              </div>
                            ) : track.reviewAmountType === "quarter_hizb" ? (
                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                {[1, 2, 3, 4].map((num) => (
                                  <button
                                    key={num}
                                    type="button"
                                    onClick={() =>
                                      updateTrack(track.id, {
                                        reviewQuarterHizbAmount: num,
                                      })
                                    }
                                    className={`px-2.5 h-8 rounded-lg text-xs font-bold transition-all ${
                                      (track.reviewQuarterHizbAmount || 1) === num
                                        ? "bg-[#1A2E1A] dark:bg-[#D4AF37] text-white dark:text-[#1A1A1A]"
                                        : "bg-gray-50 dark:bg-white/5 text-gray-500 hover:bg-gray-100"
                                    }`}
                                  >
                                    {num}
                                  </button>
                                ))}
                                <span className="text-[11px] text-gray-400 dark:text-gray-500 mr-1">
                                  ربع حزب يومياً
                                </span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2 bg-gray-50 dark:bg-white/5 p-1 rounded-xl w-fit">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateTrack(track.id, {
                                      reviewPageAmount: Math.max(
                                        1,
                                        (track.reviewPageAmount || 10) - 1,
                                      ),
                                    })
                                  }
                                  className="w-7 h-7 rounded-full bg-white dark:bg-[#2C2C2C] flex items-center justify-center font-bold text-xs shadow-sm active:scale-95 text-gray-800 dark:text-white"
                                >
                                  -
                                </button>
                                <input
                                  type="number"
                                  min="1"
                                  max="604"
                                  value={track.reviewPageAmount || 10}
                                  onChange={(e) =>
                                    updateTrack(track.id, {
                                      reviewPageAmount: Math.max(
                                        1,
                                        Math.min(604, parseInt(e.target.value) || 10),
                                      ),
                                    })
                                  }
                                  className="w-10 text-center bg-transparent border-none p-0 text-xs font-bold font-mono dark:text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateTrack(track.id, {
                                      reviewPageAmount: Math.min(
                                        604,
                                        (track.reviewPageAmount || 10) + 1,
                                      ),
                                    })
                                  }
                                  className="w-7 h-7 rounded-full bg-white dark:bg-[#2C2C2C] flex items-center justify-center font-bold text-xs shadow-sm active:scale-95 text-gray-800 dark:text-white"
                                >
                                  +
                                </button>
                                <span className="text-[11px] text-gray-400 dark:text-gray-500 px-1">
                                  صفحة يومياً
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-6 bg-gray-50 dark:bg-white/5 rounded-2xl border border-dashed border-gray-250 dark:border-white/10">
                      <p className="text-xs text-gray-400 dark:text-gray-500">
                        لا توجد مسارات مراجعة إضافية مفعّلة حالياً. اضغط على الزر أعلاه لإضافة مسار يبدأ من موضع آخر.
                      </p>
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <label className="text-sm font-bold block dark:text-white">
                    خيارات إضافية
                  </label>
                  <div className="space-y-2">
                    <label className="flex items-center gap-3 p-3 rounded-2xl border border-gray-100 dark:border-white/5 bg-gray-50 dark:bg-white/5 cursor-pointer hover:bg-gray-100 dark:hover:bg-white/10 transition-colors">
                      <input
                        type="checkbox"
                        checked={includeFixation}
                        onChange={(e) => setIncludeFixation(e.target.checked)}
                        className="w-5 h-5 rounded border-gray-300 text-[#1A2E1A] dark:text-[#D4AF37] focus:ring-[#D4AF37]"
                      />
                      <span className="text-sm font-bold dark:text-white">
                        تضمين التثبيت والمراجعة العميقة
                      </span>
                    </label>
                    <label className="flex items-center gap-3 p-3 rounded-2xl border border-gray-100 dark:border-white/5 bg-gray-50 dark:bg-white/5 cursor-pointer hover:bg-gray-100 dark:hover:bg-white/10 transition-colors">
                      <input
                        type="checkbox"
                        checked={includeRecitation}
                        onChange={(e) => setIncludeRecitation(e.target.checked)}
                        className="w-5 h-5 rounded border-gray-300 text-[#1A2E1A] dark:text-[#D4AF37] focus:ring-[#D4AF37]"
                      />
                      <div className="flex flex-col">
                        <span className="text-sm font-bold dark:text-white">
                          مهمة تسميع التثبيت
                        </span>
                        <span className="text-[10px] text-gray-500">
                          إضافة مهمة لتسميع ما تم إنجازه
                        </span>
                      </div>
                    </label>
                    <label className="flex items-center gap-3 p-3 rounded-2xl border border-gray-100 dark:border-white/5 bg-gray-50 dark:bg-white/5 cursor-pointer hover:bg-gray-100 dark:hover:bg-white/10 transition-colors">
                      <input
                        type="checkbox"
                        checked={includeListening}
                        onChange={(e) => setIncludeListening(e.target.checked)}
                        className="w-5 h-5 rounded border-gray-300 text-[#1A2E1A] dark:text-[#D4AF37] focus:ring-[#D4AF37]"
                      />
                      <div className="flex flex-col">
                        <span className="text-sm font-bold dark:text-white">
                          مهمة استماع التثبيت
                        </span>
                        <span className="text-[10px] text-gray-500">
                          إضافة مهمة استماع لمقدار التثبيت والمراجعة العميقة
                          (اختياري)
                        </span>
                      </div>
                    </label>
                  </div>
                </div>

                {includeFixation && (
                  <>
                    <div className="space-y-3">
                      <label className="text-sm font-bold block dark:text-white">
                        مقدار التثبيت والمراجعة العميقة (يومياً)
                      </label>
                      <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
                        {[
                          { id: "juz", label: "جزء" },
                          { id: "hizb", label: "حزب" },
                          { id: "half_hizb", label: "نصف حزب" },
                          { id: "quarter_hizb", label: "ربع حزب" },
                          { id: "two_pages", label: "صفحتين" },
                          { id: "page", label: "صفحة واحدة" },
                          { id: "custom_pages", label: "تحديد عدد الصفحات يدوياً (مثلاً 3 أو أكثر)" },
                        ].map((option) => (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => setFixationAmountType(option.id)}
                            className={`py-3 px-2 rounded-xl text-xs font-bold transition-all border-2 ${
                              option.id === "custom_pages" ? "col-span-2 lg:col-span-3" : ""
                            } ${
                              fixationAmountType === option.id
                                ? "border-[#D4AF37] bg-[#D4AF37]/5 text-[#1A2E1A] dark:text-[#D4AF37]"
                                : "border-transparent bg-gray-50 dark:bg-white/5 text-gray-500 dark:text-gray-400"
                            }`}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>

                      {fixationAmountType === "custom_pages" && (
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <div className="flex items-center gap-3 bg-gray-50 dark:bg-white/5 p-2 rounded-2xl w-fit border border-gray-100 dark:border-white/5 shadow-inner">
                            <button
                              type="button"
                              onClick={() =>
                                setFixationCustomPages(Math.max(1, fixationCustomPages - 1))
                              }
                              className="w-10 h-10 rounded-full bg-white dark:bg-[#2C2C2C] border border-gray-150 dark:border-none shadow flex items-center justify-center text-[#1A2E1A] dark:text-white active:scale-95 text-lg font-bold"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              min="1"
                              max="604"
                              value={fixationCustomPages}
                              onChange={(e) =>
                                setFixationCustomPages(
                                  Math.min(604, Math.max(1, parseInt(e.target.value) || 1)),
                                )
                              }
                              onFocus={(e) => e.target.select()}
                              className="text-xl font-bold text-[#1A2E1A] dark:text-white w-14 text-center bg-transparent border-none p-0 focus:ring-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none font-mono"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setFixationCustomPages(Math.min(604, fixationCustomPages + 1))
                              }
                              className="w-10 h-10 rounded-full bg-white dark:bg-[#2C2C2C] border border-gray-150 dark:border-none shadow flex items-center justify-center text-[#1A2E1A] dark:text-white active:scale-95 text-lg font-bold"
                            >
                              +
                            </button>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {[3, 4, 5, 6].map((n) => (
                              <button
                                key={n}
                                type="button"
                                onClick={() => setFixationCustomPages(n)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                                  fixationCustomPages === n
                                    ? "bg-[#1A2E1A] dark:bg-[#D4AF37] text-white dark:text-[#1A1A1A]"
                                    : "bg-gray-50 dark:bg-white/5 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"
                                }`}
                              >
                                {n} صفحات
                              </button>
                            ))}
                          </div>
                          <span className="text-xs font-bold text-gray-500 dark:text-gray-400">
                            {fixationCustomPages === 1 ? "صفحة واحدة" : fixationCustomPages === 2 ? "صفحتان" : `${fixationCustomPages} صفحات`} يومياً للتثبيت العميق
                          </span>
                        </div>
                      )}
                    </div>

                    {/* نطاق المراجعة العميقة والتثبيت */}
                    <div className="p-4 bg-gray-50 dark:bg-white/5 rounded-2xl space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-bold text-[#1A2E1A] dark:text-[#D4AF37]">
                            نطاق المراجعة العميقة والتثبيت
                          </h3>
                          <p className="text-[10px] text-gray-400 dark:text-gray-500 font-rtl">
                            اختر نطاقاً مخصصاً للمراجعة العميقة أو اتركه
                            تلقائياً يتبع نطاق المراجعة الرئيسي
                          </p>
                        </div>
                        <div className="flex bg-gray-200/50 dark:bg-black/20 p-1 rounded-xl shrink-0 self-start sm:self-auto gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setFixationRangeMode("full");
                              setIsSpecificFixation(false);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                              fixationRangeMode === "full"
                                ? "bg-white dark:bg-[#2C2C2C] text-[#1A2E1A] dark:text-[#D4AF37] shadow-sm"
                                : "text-gray-400"
                            }`}
                          >
                            تلقائي (مع المراجعة)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFixationRangeMode("specific");
                              setIsSpecificFixation(true);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                              fixationRangeMode === "specific"
                                ? "bg-white dark:bg-[#2C2C2C] text-[#1A2E1A] dark:text-[#D4AF37] shadow-sm"
                                : "text-gray-400"
                            }`}
                          >
                            أجزاء وسور
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFixationRangeMode("custom_pages");
                              setIsSpecificFixation(true);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                              fixationRangeMode === "custom_pages"
                                ? "bg-white dark:bg-[#2C2C2C] text-[#1A2E1A] dark:text-[#D4AF37] shadow-sm"
                                : "text-gray-400"
                            }`}
                          >
                            نطاق صفحات
                          </button>
                        </div>
                      </div>

                      {/* اختيار جزء البدء للتثبيت */}
                      {fixationRangeMode !== "custom_pages" && (
                        <div className="pt-3 border-t border-gray-200/50 dark:border-white/5 space-y-2">
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                            <div>
                              <label
                                htmlFor="fixation-start-juz-select"
                                className="text-xs font-bold text-[#1A2E1A] dark:text-[#D4AF37] block"
                              >
                                من أي جزء يكون البدء للتثبيت؟
                              </label>
                              <p className="text-[10px] text-gray-400 dark:text-gray-500">
                                اختر الجزء الذي تبدأ منه خطة التثبيت والمراجعة العميقة
                              </p>
                            </div>
                            <div className="w-full sm:w-72">
                              <select
                                id="fixation-start-juz-select"
                                value={fixationStartJuz}
                                onChange={(e) =>
                                  setFixationStartJuz(Number(e.target.value))
                                }
                                className="w-full bg-white dark:bg-[#2C2C2C] text-[#1A2E1A] dark:text-white border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-[#D4AF37] focus:outline-none transition-all shadow-sm cursor-pointer"
                              >
                                {Array.from({ length: 30 }, (_, i) => i + 1).map(
                                  (juzNo) => (
                                    <option
                                      key={juzNo}
                                      value={juzNo}
                                      className="dark:bg-[#2C2C2C] text-xs py-1"
                                    >
                                      {JUZ_NAMES[juzNo] || `الجزء ${juzNo}`}
                                    </option>
                                  ),
                                )}
                              </select>
                            </div>
                          </div>
                        </div>
                      )}

                      {isSpecificFixation && (
                        <div className="pt-2 space-y-4 border-t border-gray-200/50 dark:border-white/5">
                          {fixationRangeMode === "custom_pages" ? (
                            <div className="space-y-3">
                              <label className="text-xs font-bold text-gray-400 dark:text-gray-500 block">
                                حدد نطاق الصفحات المخصصة للمراجعة العميقة:
                              </label>
                              <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                  <label className="text-xs font-bold text-gray-400 dark:text-gray-500">
                                    من صفحة
                                  </label>
                                  <input
                                    type="number"
                                    onFocus={(e) => e.target.select()}
                                    min={1}
                                    max={604}
                                    value={fixationStartPage}
                                    onChange={(e) => {
                                      const val = Math.min(
                                        604,
                                        Math.max(
                                          1,
                                          parseInt(e.target.value) || 1,
                                        ),
                                      );
                                      setFixationStartPage(val);
                                    }}
                                    className="w-full bg-white dark:bg-white/5 dark:text-white border border-gray-100 dark:border-white/5 rounded-2xl px-4 py-3 text-sm focus:ring-2 focus:ring-[#D4AF37] transition-all"
                                  />
                                </div>
                                <div className="space-y-2">
                                  <label className="text-xs font-bold text-gray-400 dark:text-gray-500">
                                    إلى صفحة
                                  </label>
                                  <input
                                    type="number"
                                    onFocus={(e) => e.target.select()}
                                    min={1}
                                    max={604}
                                    value={fixationEndPage}
                                    onChange={(e) => {
                                      const val = Math.min(
                                        604,
                                        Math.max(
                                          1,
                                          parseInt(e.target.value) || 1,
                                        ),
                                      );
                                      setFixationEndPage(val);
                                    }}
                                    className="w-full bg-white dark:bg-white/5 dark:text-white border border-gray-100 dark:border-white/5 rounded-2xl px-4 py-3 text-sm focus:ring-2 focus:ring-[#D4AF37] transition-all"
                                  />
                                </div>
                              </div>
                            </div>
                          ) : (
                            <>
                              {/* Selector Tabs for fixation specific items */}
                              <div className="flex p-0.5 bg-gray-200/30 dark:bg-black/10 rounded-lg">
                                <button
                                  type="button"
                                  onClick={() => setSpecificFixationType("juz")}
                                  className={`flex-1 py-1 rounded-md text-xs font-bold transition-all ${
                                    specificFixationType === "juz"
                                      ? "bg-white dark:bg-[#2C2C2C] text-[#1A2E1A] dark:text-[#D4AF37] shadow-sm"
                                      : "text-gray-400"
                                  }`}
                                >
                                  المراجعة العميقة بالأجزاء
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSpecificFixationType("surah")
                                  }
                                  className={`flex-1 py-1 rounded-md text-xs font-bold transition-all ${
                                    specificFixationType === "surah"
                                      ? "bg-white dark:bg-[#2C2C2C] text-[#1A2E1A] dark:text-[#D4AF37] shadow-sm"
                                      : "text-gray-400"
                                  }`}
                                >
                                  المراجعة العميقة بالسور
                                </button>
                              </div>

                              {/* Selection Widgets */}
                              {specificFixationType === "juz" ? (
                                <div className="space-y-2">
                                  <label className="text-[10px] text-gray-400 dark:text-gray-500 font-bold block">
                                    اضغط لتحديد الأجزاء المخصصة للمراجعة
                                    العميقة:
                                  </label>
                                  <div className="grid grid-cols-6 gap-1.5 font-mono">
                                    {Array.from(
                                      { length: 30 },
                                      (_, i) => i + 1,
                                    ).map((n) => {
                                      const isSelected =
                                        selectedFixationJuzs.includes(n);
                                      return (
                                        <button
                                          key={n}
                                          type="button"
                                          onClick={() => toggleFixationJuz(n)}
                                          className={`py-1.5 rounded-lg text-xs font-bold transition-all ${
                                            isSelected
                                              ? "bg-[#1A2E1A] dark:bg-[#D4AF37] text-white dark:text-[#1A1A1A] shadow-sm"
                                              : "bg-white dark:bg-white/5 text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"
                                          }`}
                                        >
                                          {n}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              ) : (
                                <div className="space-y-3">
                                  <div className="relative">
                                    <Search className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                                    <input
                                      type="text"
                                      placeholder="ابحث عن سورة لتثبيتها..."
                                      value={fixationSurahSearch}
                                      onChange={(e) =>
                                        setFixationSurahSearch(e.target.value)
                                      }
                                      className="w-full pl-3 pr-8 py-1.5 rounded-lg bg-white dark:bg-white/5 text-xs border border-gray-100 dark:border-white/5 focus:outline-none focus:border-[#D4AF37]"
                                    />
                                  </div>
                                  <div className="grid grid-cols-3 gap-1.5 max-h-36 overflow-y-auto custom-scrollbar p-1">
                                    {SURAH_METADATAList.filter((s) =>
                                      s.name.includes(fixationSurahSearch),
                                    ).map((s) => {
                                      const isSelected =
                                        selectedFixationSurahs.includes(s.name);
                                      return (
                                        <button
                                          key={s.name}
                                          type="button"
                                          onClick={() =>
                                            toggleFixationSurah(s.name)
                                          }
                                          className={`py-1 text-[11px] font-bold rounded-lg transition-all text-center border truncate ${
                                            isSelected
                                              ? "bg-[#1A2E1A] border-[#1A2E1A] text-white dark:bg-[#D4AF37] dark:border-[#D4AF37] dark:text-[#1A1A1A]"
                                              : "bg-white dark:bg-white/5 border-gray-50 dark:border-white/5 text-gray-500 hover:bg-gray-100 dark:hover:bg-white/10"
                                          }`}
                                        >
                                          {s.name}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </>
                          )}

                          {/* Specific Fixation Pages stats */}
                          {getCombinedFixationPages().length > 0 ? (
                            <div className="bg-[#D4AF37]/10 dark:bg-[#D4AF37]/5 p-3 rounded-xl border border-[#D4AF37]/20 text-xs text-amber-800 dark:text-amber-300 flex justify-between font-bold">
                              <span>
                                إجمالي صفحات المراجعة العميقة المحددة:
                              </span>
                              <span>
                                {getCombinedFixationPages().length} صفحة (
                                {(
                                  getCombinedFixationPages().length / 20
                                ).toFixed(1)}{" "}
                                جزء)
                              </span>
                            </div>
                          ) : (
                            <p className="text-[10px] text-amber-500 dark:text-amber-400 text-center font-bold">
                              يرجى تحديد جزء أو سورة واحدة على الأقل أو نطاق
                              صفحات!
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="space-y-3">
                      <label className="text-sm font-bold block dark:text-white">
                        عدد مرات التكرار للتثبيت
                      </label>
                      <div className="flex items-center justify-center gap-4 bg-gray-50 dark:bg-white/5 py-3 rounded-2xl">
                        <button
                          type="button"
                          onClick={() =>
                            setFixationRepetitions(
                              Math.max(1, fixationRepetitions - 1),
                            )
                          }
                          className="w-10 h-10 rounded-full bg-white dark:bg-[#2C2C2C] shadow flex items-center justify-center text-[#1A2E1A] dark:text-white active:scale-95"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min="1"
                          value={fixationRepetitions}
                          onChange={(e) =>
                            setFixationRepetitions(
                              Math.max(1, parseInt(e.target.value) || 1),
                            )
                          }
                          onFocus={(e) => e.target.select()}
                          className="text-xl font-bold dark:text-white w-14 text-center bg-transparent border-none p-0 focus:ring-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setFixationRepetitions(fixationRepetitions + 1)
                          }
                          className="w-10 h-10 rounded-full bg-white dark:bg-[#2C2C2C] shadow flex items-center justify-center text-[#1A2E1A] dark:text-white active:scale-95"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <label className="text-sm font-bold block dark:text-white">
                        آلية التكرار لصفحات التثبيت
                      </label>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setFixationRepetitionMode("entire_portion")
                          }
                          className={`p-4 rounded-xl text-right flex flex-col gap-1.5 transition-all border-2 ${
                            fixationRepetitionMode === "entire_portion"
                              ? "border-[#D4AF37] bg-[#D4AF37]/5 text-[#1A2E1A] dark:text-[#D4AF37]"
                              : "border-transparent bg-gray-50 dark:bg-white/5 text-gray-500 dark:text-gray-400"
                          }`}
                        >
                          <span className="text-sm font-bold">
                            تكرار المقدار كاملاً
                          </span>
                          <span className="text-[10px] text-gray-500 dark:text-gray-400 font-normal leading-relaxed">
                            تثبيت {getFixationLabel(fixationAmountType)} كاملاً{" "}
                            {fixationRepetitions} مرات متتالية.
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setFixationRepetitionMode("page_by_page")
                          }
                          className={`p-4 rounded-xl text-right flex flex-col gap-1.5 transition-all border-2 ${
                            fixationRepetitionMode === "page_by_page"
                              ? "border-[#D4AF37] bg-[#D4AF37]/5 text-[#1A2E1A] dark:text-[#D4AF37]"
                              : "border-transparent bg-gray-50 dark:bg-white/5 text-gray-500 dark:text-gray-400"
                          }`}
                        >
                          <span className="text-sm font-bold">
                            تكرار كل صفحة على حدة
                          </span>
                          <span className="text-[10px] text-gray-500 dark:text-gray-400 font-normal leading-relaxed">
                            تثبيت كل صفحة على حدة {fixationRepetitions} مرات
                            للحصول على الحفظ التام لكل صفحة.
                          </span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
                </>
              )}

                {/* Info Box (Collapsible) */}
                <div className="bg-[#D4AF37]/5 dark:bg-[#D4AF37]/10 rounded-2xl border border-[#D4AF37]/10 dark:border-[#D4AF37]/20 overflow-hidden transition-all duration-300">
                  <button
                    type="button"
                    onClick={() => setShowReviewInfo(!showReviewInfo)}
                    className="w-full p-3.5 flex items-center justify-between hover:bg-[#D4AF37]/10 text-[#A5882B] dark:text-[#D4AF37] font-bold text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <Info className="w-4 h-4 text-[#D4AF37] shrink-0" />
                      <span>توضيح تفاصيل خطة المراجعة والتثبيت</span>
                    </div>
                    {showReviewInfo ? (
                      <ChevronUp className="w-4 h-4 text-[#D4AF37]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#D4AF37]" />
                    )}
                  </button>
                  
                  <AnimatePresence initial={false}>
                    {showReviewInfo && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="border-t border-[#D4AF37]/10 dark:border-[#D4AF37]/20"
                      >
                        <div className="p-4 text-[11px] text-[#A5882B] dark:text-[#D4AF37] leading-relaxed text-right w-full">
                          في خطة المراجعة ستكون المهام يومية بدون انقطاع، ستقوم بقراءة
                          أجزاء المراجعة المحددة، ثم تقوم بتكرار مقدار التثبيت حسب
                          العدد المختار. تنتهي الخطة بختم القرآن كاملاً في التثبيت.
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </>
        )}

        {/* الخطوة الخامسة: تاريخ البدء وضبط المواعيد */}
        <div className="bg-white dark:bg-sky-950/10 p-5 sm:p-6 rounded-[24px] border border-sky-500/20 border-r-4 border-r-sky-500 shadow-sm space-y-4 transition-colors">
          <div className="flex items-center gap-3 border-b border-sky-500/10 pb-3">
            <span className="w-8 h-8 rounded-full bg-sky-500 text-white flex items-center justify-center font-bold text-sm">
              {mainPlanType === "memorization" ? "٥" : "٣"}
            </span>
            <h3 className="font-extrabold text-[#1A2E1A] dark:text-sky-400 text-base">
              تاريخ وخيارات انطلاق الخطة
            </h3>
          </div>

          {/* First Day of the Week */}
          <div className="space-y-3">
            <label className="text-sm font-bold block dark:text-white">
              اليوم الأول في الأسبوع
            </label>
            <div className="relative">
              <select
                value={firstDayOfWeek}
                onChange={(e) => setFirstDayOfWeek(Number(e.target.value))}
                className="w-full py-2.5 px-3.5 bg-gray-50 dark:bg-[#1A1A1A] border border-[#1A2E1A]/15 dark:border-white/10 rounded-xl text-xs font-extrabold text-[#1A2E1A] dark:text-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/50 hover:border-amber-500/40 outline-none transition-all shadow-sm"
              >
                <option value={0}>الأحد</option>
                <option value={1}>الإثنين</option>
                <option value={2}>الثلاثاء</option>
                <option value={3}>الأربعاء</option>
                <option value={4}>الخميس</option>
                <option value={5}>الجمعة</option>
                <option value={6}>السبت</option>
              </select>
            </div>
          </div>

          {/* Start Date */}
          <div className="space-y-3">
            <label className="text-sm font-bold block dark:text-white">
              تاريخ بداية الخطة
            </label>
            <div className="relative">
              <CalendarIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 dark:text-gray-500 pointer-events-none" />
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={`w-full bg-gray-50 dark:bg-white/5 dark:text-white border-none rounded-2xl pr-4 pl-12 py-4 text-sm focus:ring-2 transition-all ${
                  isDateValid
                    ? "focus:ring-[#D4AF37]"
                    : "focus:ring-red-500 ring-2 ring-red-500/50"
                }`}
              />
            </div>
            {!isDateValid && (
              <div className="bg-red-50 dark:bg-red-950/20 p-4 rounded-2xl border border-red-100 dark:border-red-950/30 text-xs text-red-600 dark:text-red-400 space-y-2">
                <p className="font-bold">
                  تنبيه: يجب أن تبدأ الخطة في أول يوم من الأسبوع (
                  {DAYS_AR[firstDayOfWeek]})!
                </p>
                <p>
                  التاريخ المحدد يوافق يوم ({DAYS_AR[dateDayOfWeek]}). خطة الحفظ
                  لا يمكن أن تبدأ من وسط الأسبوع.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setStartDate(
                      getNearestMatchingDate(startDate, firstDayOfWeek),
                    )
                  }
                  className="text-xs text-[#D4AF37] hover:underline font-bold mt-1 inline-flex items-center gap-1 active:scale-95 transition-transform"
                >
                  ✦ اضبط التاريخ تلقائياً إلى أقرب يوم {DAYS_AR[firstDayOfWeek]}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* ملخص الخطة وهيكليتها */}
        <div className="bg-[#1A2E1A]/5 dark:bg-[#D4AF37]/5 p-5 sm:p-6 rounded-[24px] border border-[#1A2E1A]/10 dark:border-[#D4AF37]/15 space-y-4">
          <button
            type="button"
            onClick={() => setShowPlanSummary(!showPlanSummary)}
            className="w-full flex items-center justify-between gap-2 border-b border-[#1A2E1A]/10 dark:border-[#D4AF37]/10 pb-3 hover:opacity-80 transition-opacity cursor-pointer text-right"
          >
            <div className="flex items-center gap-2">
              <BookOpen
                className="w-5 h-5 text-[#1A2E1A] dark:text-[#D4AF37]"
                strokeWidth={2.5}
              />
              <h3 className="text-sm font-extrabold text-[#1A2E1A] dark:text-[#D4AF37]">
                📋 ملخص وهيكلية خطتك المخصصة
              </h3>
            </div>
            {showPlanSummary ? (
              <ChevronUp className="w-5 h-5 text-gray-500 dark:text-gray-400 shrink-0" />
            ) : (
              <ChevronDown className="w-5 h-5 text-gray-500 dark:text-gray-400 shrink-0" />
            )}
          </button>

          <AnimatePresence initial={false}>
            {showPlanSummary && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.25, ease: "easeInOut" }}
                className="overflow-hidden space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-xs pt-1">
                  <div className="flex justify-between py-1.5 border-b border-gray-150/50 dark:border-white/5">
                    <span className="text-gray-500 dark:text-gray-400 font-medium">
                      نوع الخطة المختار:
                    </span>
                    <span className="font-bold text-[#1A2E1A] dark:text-white">
                      {getPlanTypeLabel()}
                    </span>
                  </div>

                  {mainPlanType === "memorization" && (
                    <>
                      <div className="flex justify-between py-1.5 border-b border-gray-150/50 dark:border-white/5">
                        <span className="text-gray-500 dark:text-gray-400 font-medium">
                          المقرر للحفظ الجديد:
                        </span>
                        <span
                          className="font-bold text-[#1A2E1A] dark:text-white"
                          dir="rtl"
                        >
                          {getNewMemorizationSummary()}
                        </span>
                      </div>
                      <div className="flex justify-between py-1.5 border-b border-gray-150/50 dark:border-white/5">
                        <span className="text-gray-500 dark:text-gray-400 font-medium">
                          مقدار الحفظ اليومي:
                        </span>
                        <span className="font-bold text-[#1A2E1A] dark:text-white">
                          {dailyAmountLabels[dailyAmount] || dailyAmount}
                        </span>
                      </div>
                      <div className="flex justify-between py-1.5 border-b border-gray-150/50 dark:border-white/5">
                        <span className="text-gray-500 dark:text-gray-400 font-medium font-rtl">
                          المحفوظ القديم المراجع:
                        </span>
                        <span
                          className="font-bold text-[#1A2E1A] dark:text-white text-left max-w-[200px] truncate"
                          title={getOldMemorizationSummary()}
                        >
                          {hasOldMemorization && oldPagesCount > 0
                            ? `${oldPagesCount} صفحة`
                            : "لا يوجد"}
                        </span>
                      </div>
                    </>
                  )}

                  {mainPlanType === "review" && (
                    <div className="flex justify-between py-1.5 border-b border-gray-150/50 dark:border-white/5">
                      <span className="text-gray-500 dark:text-gray-400 font-medium">
                        محفوظ المراجعة المختار:
                      </span>
                      <span className="font-bold text-[#1A2E1A] dark:text-white">
                        {reviewTab === "presets"
                          ? (selectedPresetId === "fami_bi_shawq"
                              ? "القرآن الكريم كاملاً (أحزاب فمي بشوق السبعة)"
                              : selectedPresetId === "mufassal_fixation"
                              ? "الأجزاء الثلاثة الأخيرة (المفصل - من ق إلى الناس)"
                              : "القرآن الكريم كاملاً (دورة متجددة)")
                          : reviewRangeMode === "full"
                          ? "القرآن الكريم كاملاً"
                          : `${getCombinedReviewPages().length} صفحة`}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between py-1.5 border-b border-gray-150/50 dark:border-white/5">
                    <span className="text-gray-500 dark:text-gray-400 font-medium">
                      اليوم الأول من الأسبوع:
                    </span>
                    <span className="font-bold text-[#1A2E1A] dark:text-white">
                      {DAYS_AR[firstDayOfWeek]}
                    </span>
                  </div>

                  <div className="flex justify-between py-1.5 border-b border-gray-150/50 dark:border-white/5">
                    <span className="text-gray-500 dark:text-gray-400 font-medium">
                      تاريخ البدء:
                    </span>
                    <span
                      className="font-bold text-[#1A2E1A] dark:text-white"
                      dir="ltr"
                    >
                      {startDate}
                    </span>
                  </div>

                  <div className="flex justify-between py-1.5 border-b border-gray-150/50 dark:border-white/5 sm:col-span-2">
                    <span className="text-gray-500 dark:text-gray-400 font-medium">
                      مدة الخطة المتوقعة:
                    </span>
                    <span className="font-bold text-amber-600 dark:text-[#D4AF37]">
                      {getExpectedDuration()}
                    </span>
                  </div>
                </div>

                <div className="bg-[#1A2E1A]/5 dark:bg-white/5 p-3.5 rounded-xl border border-[#1A2E1A]/5 dark:border-white/10 space-y-1.5">
                  <span className="text-[11px] font-extrabold text-[#1A2E1A] dark:text-[#D4AF37] block">
                    💡 آلية سير وتطبيق الخطة:
                  </span>
                  <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed font-medium">
                    {getPlanMechanismExplanation()}
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {!isSelectionValid && (
          <div className="p-4 bg-amber-50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-400 text-xs rounded-2xl border border-amber-100 dark:border-amber-900/30 text-right leading-relaxed font-rtl">
            ⚠️ يرجى تحديد {juzPlanStartMode === "juz" ? "جزء واحد" : "سورة واحدة"} على الأقل للحفظ قبل حفظ الخطة والبدء.
          </div>
        )}

        {saveError && !showConfirmModal && (
          <div className="p-4 bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 text-xs rounded-2xl border border-red-100 dark:border-red-900/30 text-right leading-relaxed font-rtl">
            ⚠️ {saveError}
          </div>
        )}

        <button
          onClick={() => {
            if (canProceed) {
              setSaveError(null);
              setShowConfirmModal(true);
            }
          }}
          disabled={!canProceed}
          className={`w-full py-5 rounded-2xl font-bold shadow-lg flex items-center justify-center gap-2 transition-all ${
            canProceed
              ? "bg-[#1A2E1A] dark:bg-[#D4AF37] text-white dark:text-[#1A1A1A] hover:scale-[1.01] active:scale-95 shadow-[#1A2E1A]/20 dark:shadow-[#D4AF37]/10 cursor-pointer"
              : "bg-gray-200 dark:bg-white/5 text-gray-400 dark:text-gray-500 cursor-not-allowed opacity-60"
          }`}
        >
          <Save className="w-5 h-5" />
          <span>
            {isEditMode ? "حفظ التعديلات والاستمرار" : "حفظ الخطة والبدء"}
          </span>
        </button>

        {/* نافذة تأكيد الخطة المنبثقة */}
        {showConfirmModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-white dark:bg-[#1E1E1E] w-full max-w-xs p-5 rounded-[24px] border border-[#1A2E1A]/10 dark:border-white/10 shadow-2xl space-y-4 text-center">
              <div className="space-y-1">
                <h3 className="text-sm font-extrabold text-[#1A2E1A] dark:text-white flex items-center justify-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-[#D4AF37]" />
                  <span>تأكيد تفعيل الخطة</span>
                </h3>
                <p className="text-[10px] text-gray-500 dark:text-gray-400">
                  هل أنت مستعد لبدء خطتك الجديدة الممتدة لـ <span className="font-bold text-amber-600 dark:text-[#D4AF37]">{getExpectedDuration()}</span>؟
                </p>
              </div>

              {saveError && (
                <div className="p-2.5 bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 text-[10px] rounded-xl border border-red-100 dark:border-red-900/30 text-right leading-relaxed font-rtl">
                  ⚠️ {saveError}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving}
                  className={`flex-1 py-2.5 font-bold rounded-xl transition-all text-center text-xs ${
                    isSaving
                      ? "bg-gray-200 dark:bg-white/5 text-gray-400 dark:text-gray-500 cursor-not-allowed opacity-50"
                      : "bg-[#1A2E1A] dark:bg-[#D4AF37] text-white dark:text-[#1A1A1A] cursor-pointer hover:scale-[1.01] active:scale-95"
                  }`}
                >
                  {isSaving ? "جاري البدء..." : "نعم، ابدأ الآن"}
                </button>
                <button
                  type="button"
                  onClick={() => !isSaving && setShowConfirmModal(false)}
                  disabled={isSaving}
                  className={`flex-1 py-2.5 font-bold rounded-xl transition-all text-center text-xs ${
                    isSaving
                      ? "bg-gray-100/50 dark:bg-white/5 text-gray-400 dark:text-gray-600 cursor-not-allowed"
                      : "bg-gray-100 dark:bg-white/5 text-gray-500 dark:text-gray-400 cursor-pointer hover:bg-gray-200 dark:hover:bg-white/10 active:scale-95"
                  }`}
                >
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
