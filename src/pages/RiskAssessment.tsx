import { useState, useEffect, useRef } from 'react';
import { 
  Activity, AlertCircle, CheckCircle2, Info, ArrowRight,
  Heart, Thermometer, Droplets, Clock, User, FileText, X,
  TrendingUp, Calendar, Download
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Card, CardContent } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartLegend } from '@/components/ui/chart';
import { LineChart, CartesianGrid, XAxis, YAxis, Line } from 'recharts';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { API_BASE_URL } from '@/lib/api';
import { downloadAssessmentReport } from '@/lib/assessmentReport';

interface RiskResultData {
  level: 'low' | 'medium' | 'high';
  score: number;
  confidence: number;
  factors: string[];
  recommendations: string[];
  vitalContributions?: Array<{ feature: string; label: string; contribution: number; reason: string; value: number; unit: string }>;
  measurementFlags?: Array<{ feature: string; label: string; value: number; unit: string; reason: string; status: string }>;
  symptomContributions?: Array<{ symptom: string; contribution: number; reason: string }>;
  correlations?: Array<{ symptom: string; vital: string; vitalLabel: string; vitalValue: number; vitalUnit: string; relationship: string; strength: string }>;
  historyCorrelations?: Array<{ history: string; historyLabel: string; vital: string; vitalLabel: string; vitalValue: number; vitalUnit: string; relationship: string; strength: string }>;
  previousRisk?: number | null;
  deltaRisk?: number | null;
  alertStatus?: string;
  riskCategories?: Array<{ name: string; status: string; evidence: string[]; note?: string }>;
  historyContributions?: Array<{ feature: string; label: string; contribution: number; reason: string }>;
  protectiveFactors?: string[];
  previousPregnancyHistory?: PreviousPregnancyHistory;
  currentSymptoms?: string[];
  modelVersion?: string;
  expandedFeatureSetUsed?: boolean;
  shapAvailable?: boolean;
  riskProbabilities?: { low: number; medium: number; high: number };
  urgentSymptoms?: string[];
}

interface ResearchModelResult {
  status: 'disabled' | 'unavailable' | 'available';
  prediction?: {
    modelVersion: string;
    inputScope?: 'x1-x6' | 'x1-x8';
    riskLevel: 'low' | 'medium' | 'high';
    riskProbabilities: { low: number; medium: number; high: number };
    trainingRangeAssessment?: 'available' | 'unavailable';
    trainingRangeFlags?: Array<{ feature: string; value: number; trainingMinimum: number; trainingMaximum: number }>;
    predictedClassShap: {
      baselineRawScore: number;
      contributions: Array<{ feature: string; value: number }>;
    };
  };
}

interface PreviousPregnancyHistory {
  gravida: number | null;
  para: number | null;
  liveBirths: number | null;
  pregnancyLosses: number | null;
  previousCesareanSections: number | null;
  previousMultiplePregnancy: boolean | null;
  outcomes: string[];
  deliveryMethods: string[];
  complications: string[];
  unknown: boolean;
  previousPregnancyOutcomeCode?: number;
}

interface AssessmentFormData {
  age: string;
  systolicBP: string;
  diastolicBP: string;
  bloodSugar: string;
  bloodSugarUnit: string;
  bodyTemp: string;
  heartRate: string;
  pregnancyWeek: string;
  careStage: string;
  postpartumDay: string;
}

interface AssessmentDraft {
  version: 1;
  ownerUserId: string;
  formData: AssessmentFormData;
  selectedSymptoms: string[];
  previousPregnancyHistory: PreviousPregnancyHistory;
  additionalNotes: string;
  selectedPatientId: string;
}

interface RiskResult {
  id?: string;
  result: RiskResultData;
  pregnancyWeek?: number;
  careStage?: 'antenatal' | 'delivery' | 'postpartum';
  postpartumDay?: number;
  symptoms?: string[];
  notes?: string;
  timestamp: string;
  userId?: string;
  vitals?: {
    age: number;
    systolicBP: number;
    diastolicBP: number;
    bloodSugar: number;
    bodyTemp: number;
    heartRate: number;
  };
  previousPregnancyHistory?: PreviousPregnancyHistory;
  previousPregnancyOutcomeCode?: number;
  researchModel?: ResearchModelResult;
}

const symptomsList = [
  'Headache',
  'Dizziness',
  'Blurred Vision',
  'Abdominal Pain',
  'Vaginal Bleeding',
  'Severe Swelling',
  'Reduced Fetal Movement',
  'Fever',
  'Nausea/Vomiting',
  'Difficulty Breathing',
  'None'
];

const historyGroups = [
  { key: 'outcomes', label: 'Previous Pregnancy Outcome', options: ['No previous pregnancy', 'Previous pregnancy with no reported complication', 'Live birth', 'Stillbirth', 'Neonatal death', 'Miscarriage', 'Recurrent miscarriage', 'Termination of pregnancy', 'Termination for medical or fetal reason', 'Ectopic pregnancy', 'Molar pregnancy', 'Pregnancy loss, outcome unspecified', 'Previous multiple pregnancy', 'Previous pregnancy with multiple births', 'Previous pregnancy outcome unknown'] },
  { key: 'deliveryMethods', label: 'Previous Delivery Method', options: ['No previous delivery', 'Spontaneous vaginal delivery', 'Assisted vaginal delivery', 'Caesarean section', 'Emergency Caesarean section', 'Elective Caesarean section', 'Instrumental delivery', 'Delivery method unknown'] },
  { key: 'complications', label: 'Previous Pregnancy Complications', options: ['pre-eclampsia', 'gestational hypertension', 'eclampsia', 'gestational diabetes', 'postpartum haemorrhage', 'antepartum haemorrhage', 'preterm birth', 'premature rupture of membranes', 'fetal growth restriction', 'small-for-gestational-age baby', 'placental abruption', 'placenta previa', 'anaemia in pregnancy', 'maternal infection', 'obstructed labour', 'prolonged labour', 'birth trauma', 'ICU admission during pregnancy or childbirth', 'maternal near-miss event', 'blood transfusion', 'uterine surgery', 'pregnancy complication, other', 'No known previous complication'] },
] as const;

const initialHistory: PreviousPregnancyHistory = { gravida: null, para: null, liveBirths: null, pregnancyLosses: null, previousCesareanSections: null, previousMultiplePregnancy: null, outcomes: [], deliveryMethods: [], complications: [], unknown: false };

const initialFormData: AssessmentFormData = {
  age: '',
  systolicBP: '',
  diastolicBP: '',
  bloodSugar: '',
  bloodSugarUnit: 'mmol/L',
  bodyTemp: '',
  heartRate: '',
  pregnancyWeek: '',
  careStage: 'antenatal',
  postpartumDay: '',
};
const assessmentDraftKey = 'mamacare-risk-assessment-draft';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isAssessmentFormData = (value: unknown): value is AssessmentFormData =>
  isRecord(value)
  && ['age', 'systolicBP', 'diastolicBP', 'bloodSugar', 'bloodSugarUnit', 'bodyTemp', 'heartRate', 'pregnancyWeek', 'careStage', 'postpartumDay']
    .every((field) => typeof value[field] === 'string');

const isPreviousPregnancyHistory = (value: unknown): value is PreviousPregnancyHistory => {
  if (!isRecord(value)) return false;
  const countFields = ['gravida', 'para', 'liveBirths', 'pregnancyLosses', 'previousCesareanSections'];
  return countFields.every((field) => value[field] === null || typeof value[field] === 'number')
    && (value.previousMultiplePregnancy === null || typeof value.previousMultiplePregnancy === 'boolean')
    && Array.isArray(value.outcomes) && value.outcomes.every((item) => typeof item === 'string')
    && Array.isArray(value.deliveryMethods) && value.deliveryMethods.every((item) => typeof item === 'string')
    && Array.isArray(value.complications) && value.complications.every((item) => typeof item === 'string')
    && typeof value.unknown === 'boolean'
    && (value.previousPregnancyOutcomeCode === undefined || typeof value.previousPregnancyOutcomeCode === 'number');
};

const isAssessmentDraft = (value: unknown): value is AssessmentDraft =>
  isRecord(value)
  && value.version === 1
  && typeof value.ownerUserId === 'string'
  && isAssessmentFormData(value.formData)
  && Array.isArray(value.selectedSymptoms) && value.selectedSymptoms.every((item) => typeof item === 'string')
  && isPreviousPregnancyHistory(value.previousPregnancyHistory)
  && typeof value.additionalNotes === 'string'
  && typeof value.selectedPatientId === 'string';

const loadAssessmentDraft = (): { draft: AssessmentDraft | null; notice: string | null } => {
  if (typeof window === 'undefined') return { draft: null, notice: null };
  try {
    const storedDraft = window.sessionStorage.getItem(assessmentDraftKey);
    if (!storedDraft) return { draft: null, notice: null };
    const parsedDraft: unknown = JSON.parse(storedDraft);
    if (isAssessmentDraft(parsedDraft)) {
      return {
        draft: parsedDraft,
        notice: 'Your entries from the previous attempt were restored in this tab. The assessment has not been run again.',
      };
    }
    window.sessionStorage.removeItem(assessmentDraftKey);
    return { draft: null, notice: 'A saved draft could not be restored. Please review and re-enter your information.' };
  } catch (error) {
    console.error('Unable to restore the assessment draft:', error);
    return { draft: null, notice: 'Unable to access the saved draft. Please keep this page open while correcting the form.' };
  }
};

const researchFeatureLabels: Record<string, string> = {
  age: 'Age',
  systolicBP: 'Systolic blood pressure',
  diastolicBP: 'Diastolic blood pressure',
  bloodSugarMmolL: 'Blood sugar',
  bodyTemp: 'Body temperature',
  heartRate: 'Heart rate',
  x1_age_years: 'Age',
  x2_systolic_bp_mmhg: 'Systolic blood pressure',
  x3_diastolic_bp_mmhg: 'Diastolic blood pressure',
  x4_blood_sugar_mmol_l: 'Blood sugar',
  x5_body_temp_c: 'Body temperature',
  x6_heart_rate_bpm: 'Heart rate',
};

const getReadableResearchFeatureLabel = (feature: string) => {
  if (researchFeatureLabels[feature]) return researchFeatureLabels[feature];
  return feature
    .replace(/^x[1-8]_/, '')
    .replace(/^history_status_code$/, 'Previous-pregnancy history status')
    .replace(/^symptoms_status_code$/, 'Current-symptoms status')
    .replace(/^(outcomes|delivery_methods|complications|symptom)_/, '$1: ')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());
};

export default function RiskAssessment() {
  const { t } = useLanguage();
  const { isAuthenticated, isLoading: isAuthLoading, getToken, user } = useAuth();
  const canEnterPreviousHistory = ['clinician', 'data_entry', 'admin', 'superadmin'].includes(user?.role);
  const canViewResearchModel = ['clinician', 'admin', 'superadmin'].includes(user?.role);
  const [loadedAssessmentDraft] = useState(loadAssessmentDraft);
  const [draftNotice, setDraftNotice] = useState<string | null>(loadedAssessmentDraft.draft ? null : loadedAssessmentDraft.notice);
  const [assessmentError, setAssessmentError] = useState<string | null>(null);
  const initialDraftProcessed = useRef(false);
  const activeDraftUserId = useRef<string | null>(null);
  const [isAssessing, setIsAssessing] = useState(false);
  const [riskResult, setRiskResult] = useState<RiskResult | null>(null);
  const [showFullShapAudit, setShowFullShapAudit] = useState(false);
  const [assessmentSummary, setAssessmentSummary] = useState('');
  const [assessmentSummaryLoading, setAssessmentSummaryLoading] = useState(false);
  const [assessmentSummaryError, setAssessmentSummaryError] = useState('');
  const [pastAssessments, setPastAssessments] = useState<RiskResult[]>([]);
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [previousPregnancyHistory, setPreviousPregnancyHistory] = useState<PreviousPregnancyHistory>(initialHistory);
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [patients, setPatients] = useState<Array<{ id: string; patientId: string; name: string }>>([]);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [formData, setFormData] = useState<AssessmentFormData>(initialFormData);

  // Fetch past assessments on mount
  useEffect(() => {
    if (isAuthenticated) {
      fetchPastAssessments();
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthLoading) return;
    if (!isAuthenticated || !user?.id) {
      initialDraftProcessed.current = true;
      activeDraftUserId.current = null;
      try {
        window.sessionStorage.removeItem(assessmentDraftKey);
        setDraftNotice(null);
      } catch (error) {
        console.error('Unable to discard the signed-out assessment draft:', error);
        setDraftNotice('A recovery draft could not be cleared. Close this tab before another user uses it.');
      }
      setFormData(initialFormData);
      setSelectedSymptoms([]);
      setPreviousPregnancyHistory(initialHistory);
      setAdditionalNotes('');
      setSelectedPatientId('');
      setRiskResult(null);
      return;
    }
    if (activeDraftUserId.current && activeDraftUserId.current !== user.id) {
      activeDraftUserId.current = user.id;
      try {
        window.sessionStorage.removeItem(assessmentDraftKey);
        setDraftNotice('A recovery draft from another signed-in account was discarded.');
      } catch (error) {
        console.error("Unable to discard another account's assessment draft:", error);
        setDraftNotice('A recovery draft could not be cleared. Close this tab before another user uses it.');
      }
      setFormData(initialFormData);
      setSelectedSymptoms([]);
      setPreviousPregnancyHistory(initialHistory);
      setAdditionalNotes('');
      setSelectedPatientId('');
      setRiskResult(null);
      return;
    }
    if (initialDraftProcessed.current) {
      activeDraftUserId.current = user.id;
      return;
    }
    initialDraftProcessed.current = true;
    activeDraftUserId.current = user.id;
    const draft = loadedAssessmentDraft.draft;
    if (!draft) return;
    if (draft.ownerUserId !== user.id) {
      try {
        window.sessionStorage.removeItem(assessmentDraftKey);
        setDraftNotice('A recovery draft from another or signed-out session was discarded.');
      } catch (error) {
        console.error('Unable to discard an unrelated assessment draft:', error);
        setDraftNotice('A recovery draft could not be cleared. Close this tab before another user uses it.');
      }
      setFormData(initialFormData);
      setSelectedSymptoms([]);
      setPreviousPregnancyHistory(initialHistory);
      setAdditionalNotes('');
      setSelectedPatientId('');
      return;
    }
    setFormData(draft.formData);
    setSelectedSymptoms(draft.selectedSymptoms);
    setPreviousPregnancyHistory(draft.previousPregnancyHistory);
    setAdditionalNotes(draft.additionalNotes);
    setSelectedPatientId(draft.selectedPatientId);
    setDraftNotice('Your entries from the previous attempt were restored in this tab. The assessment has not been run again.');
  }, [isAuthLoading, isAuthenticated, user?.id, loadedAssessmentDraft.draft]);

  useEffect(() => {
    if (user?.role !== 'data_entry') return;
    fetch(`${API_BASE_URL}/clinical/patients`, { headers: { Authorization: `Bearer ${getToken()}` } })
      .then(response => response.ok ? response.json() : [])
      .then(setPatients)
      .catch(() => toast.error('Unable to load patients'));
  }, [user?.role, getToken]);

  const fetchPastAssessments = async () => {
    try {
      const token = getToken();
      if (!token) return;

      const response = await fetch(`${API_BASE_URL}/risk-assessment/history`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (response.ok) {
        const data = await response.json();
        setPastAssessments(data);
      }
    } catch (error) {
      console.error('Error fetching past assessments:', error);
    }
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    setAssessmentError(null);
    if (riskResult) setRiskResult(null);
  };

  const toggleSymptom = (symptom: string) => {
    setAssessmentError(null);
    if (symptom === 'None') {
      setSelectedSymptoms(['None']);
    } else {
      setSelectedSymptoms(prev => {
        const withoutNone = prev.filter(s => s !== 'None');
        if (withoutNone.includes(symptom)) {
          return withoutNone.filter(s => s !== symptom);
        } else {
          return [...withoutNone, symptom];
        }
      });
    }
  };

  const updateHistoryCount = (field: keyof Pick<PreviousPregnancyHistory, 'gravida' | 'para' | 'liveBirths' | 'pregnancyLosses' | 'previousCesareanSections'>, value: string) => {
    setAssessmentError(null);
    const hasPreviousPregnancy = value !== '' && Number(value) > 0;
    setPreviousPregnancyHistory(prev => ({
      ...prev,
      [field]: value === '' ? null : Number(value),
      outcomes: hasPreviousPregnancy
        ? prev.outcomes.filter(item => item !== 'No previous pregnancy' && item !== 'Previous pregnancy outcome unknown')
        : prev.outcomes,
      deliveryMethods: hasPreviousPregnancy ? prev.deliveryMethods.filter(item => !item.toLowerCase().includes('unknown')) : prev.deliveryMethods,
      complications: hasPreviousPregnancy ? prev.complications.filter(item => !item.toLowerCase().includes('unknown')) : prev.complications,
      unknown: hasPreviousPregnancy ? false : prev.unknown,
    }));
  };

  const getHistoryValues = (groupKey: 'outcomes' | 'deliveryMethods' | 'complications') => previousPregnancyHistory[groupKey];

  const addHistoryValue = (groupKey: 'outcomes' | 'deliveryMethods' | 'complications', option: string) => {
    if (!option) return;
    setAssessmentError(null);
    if (groupKey === 'outcomes' && option === 'No previous pregnancy') {
      setPreviousPregnancyHistory({ ...initialHistory, outcomes: [option] });
      return;
    }
    if (groupKey === 'outcomes' && option === 'Previous pregnancy outcome unknown') {
      setPreviousPregnancyHistory({ ...initialHistory, unknown: true, outcomes: [option] });
      return;
    }
    setPreviousPregnancyHistory(prev => {
      const exclusiveOptions = groupKey === 'deliveryMethods'
        ? ['No previous delivery', 'Delivery method unknown']
        : groupKey === 'complications'
          ? ['No known previous complication']
          : [];
      if (exclusiveOptions.includes(option)) {
        return { ...prev, [groupKey]: [option] };
      }
      const multiplePregnancySelected = groupKey === 'outcomes'
        && (prev.outcomes.includes('Previous multiple pregnancy') || prev.outcomes.includes('Previous pregnancy with multiple births') || option === 'Previous multiple pregnancy' || option === 'Previous pregnancy with multiple births');
      const groupValues = prev[groupKey].filter(value => !exclusiveOptions.includes(value));
      return {
        ...prev,
        previousMultiplePregnancy: multiplePregnancySelected ? true : prev.previousMultiplePregnancy,
        unknown: false,
        outcomes: prev.outcomes.filter(value => value !== 'No previous pregnancy' && value !== 'Previous pregnancy outcome unknown'),
        [groupKey]: groupValues.includes(option) ? groupValues : [...groupValues, option],
      };
    });
  };

  const removeHistoryValue = (groupKey: 'outcomes' | 'deliveryMethods' | 'complications', option: string) => {
    setAssessmentError(null);
    setPreviousPregnancyHistory(prev => ({
      ...prev,
      previousMultiplePregnancy: groupKey === 'outcomes' && ['Previous multiple pregnancy', 'Previous pregnancy with multiple births'].includes(option)
        ? (prev.outcomes.some(value => value !== option && ['Previous multiple pregnancy', 'Previous pregnancy with multiple births'].includes(value)) ? true : null)
        : prev.previousMultiplePregnancy,
      unknown: option === 'Previous pregnancy outcome unknown' ? false : prev.unknown,
      [groupKey]: prev[groupKey].filter(value => value !== option),
    }));
  };

  const saveAssessmentDraft = () => {
    if (!isAuthenticated || typeof user?.id !== 'string') {
      setDraftNotice('Sign in to save a temporary recovery draft for this tab.');
      return;
    }
    try {
      window.sessionStorage.setItem(assessmentDraftKey, JSON.stringify({
        version: 1,
        ownerUserId: user.id,
        formData,
        selectedSymptoms,
        previousPregnancyHistory,
        additionalNotes,
        selectedPatientId,
      } satisfies AssessmentDraft));
      setDraftNotice('Your entries are temporarily saved in this browser tab until it closes or an assessment succeeds.');
    } catch (error) {
      console.error('Unable to save the assessment draft:', error);
      setDraftNotice('The form is still available on this page, but this browser could not save a recovery draft. Keep the page open while correcting it.');
    }
  };

  const clearAssessmentDraft = () => {
    try {
      window.sessionStorage.removeItem(assessmentDraftKey);
      setDraftNotice(null);
    } catch (error) {
      console.error('Unable to clear the assessment draft:', error);
      setDraftNotice('Assessment completed, but the temporary browser draft could not be cleared. Close this tab to discard it.');
    }
  };

  const reportAssessmentError = (reason: string) => {
    const message = `Assessment not completed: ${reason}`;
    setAssessmentError(`${message} Your entries have been kept. Correct the form and try again.`);
    toast.error(message);
  };

  const assessRisk = async () => {
    setAssessmentError(null);
    saveAssessmentDraft();

    if (!isAuthenticated) {
      reportAssessmentError('Please sign in to use the risk assessment.');
      return;
    }
    if (user?.role === 'data_entry' && !selectedPatientId) {
      reportAssessmentError('Select a patient before recording an assessment.');
      return;
    }

    // Validate inputs
    const requiredFields = ['age', 'systolicBP', 'diastolicBP', 'bloodSugar', 'bodyTemp', 'heartRate'];
    const missingFields = requiredFields.filter(f => !formData[f as keyof typeof formData]);
    if (missingFields.length > 0) {
      const fieldLabels: Record<string, string> = {
        age: t('age'),
        systolicBP: t('systolicBP'),
        diastolicBP: t('diastolicBP'),
        bloodSugar: t('bloodSugar'),
        bodyTemp: t('bodyTemp'),
        heartRate: t('heartRate'),
      };
      reportAssessmentError(`Complete all required vital-sign fields: ${missingFields.map(field => fieldLabels[field] || field).join(', ')}.`);
      return;
    }
    if (previousPregnancyHistory.gravida !== null && previousPregnancyHistory.para !== null && previousPregnancyHistory.para > previousPregnancyHistory.gravida) {
      reportAssessmentError('Para cannot exceed Gravida.');
      return;
    }

    setIsAssessing(true);

    try {
      const token = getToken();
      const response = await fetch(`${API_BASE_URL}/risk-assessment`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          age: parseInt(formData.age),
          systolicBP: parseInt(formData.systolicBP),
          diastolicBP: parseInt(formData.diastolicBP),
          bloodSugar: parseFloat(formData.bloodSugar),
          bloodSugarUnit: formData.bloodSugarUnit,
          bodyTemp: parseFloat(formData.bodyTemp),
          heartRate: parseInt(formData.heartRate),
          pregnancyWeek: formData.careStage !== 'postpartum' && formData.pregnancyWeek ? parseInt(formData.pregnancyWeek) : undefined,
          careStage: formData.careStage,
          postpartumDay: formData.careStage === 'postpartum' && formData.postpartumDay ? parseInt(formData.postpartumDay) : undefined,
          patientId: selectedPatientId || undefined,
          symptoms: selectedSymptoms.filter(s => s !== 'None'),
          symptomsStatus: selectedSymptoms.includes('None') ? 'none_reported' : selectedSymptoms.length ? 'reported' : 'not_collected',
          notes: additionalNotes,
          previousPregnancyHistory,
        }),
      });

      if (response.ok) {
        let result: RiskResult;
        try {
          result = await response.json();
        } catch (error) {
          console.error('Unable to read successful assessment response:', error);
          reportAssessmentError('The server response could not be read. Check assessment history before retrying, because the assessment may already have been saved.');
          return;
        }
        setRiskResult(result);
        clearAssessmentDraft();
        toast.success('Assessment completed successfully!');
        // Refresh past assessments
        fetchPastAssessments();
      } else {
        let reason = `The server returned an error (HTTP ${response.status}).`;
        try {
          const errorBody: unknown = await response.json();
          if (isRecord(errorBody) && typeof errorBody.error === 'string') reason = errorBody.error;
        } catch (error) {
          console.error('Unable to read assessment error response:', error);
        }
        reportAssessmentError(reason);
      }
    } catch (error) {
      console.error('Assessment error:', error);
      reportAssessmentError('The assessment service could not be reached. Check the connection and try again.');
    } finally {
      setIsAssessing(false);
    }
  };

  const getRiskColor = (level: string) => {
    switch (level) {
      case 'low': return 'text-green-600 bg-green-50 border-green-200';
      case 'medium': return 'text-amber-600 bg-amber-50 border-amber-200';
      case 'high': return 'text-red-600 bg-red-50 border-red-200';
      default: return '';
    }
  };

  const getRiskIcon = (level: string) => {
    switch (level) {
      case 'low': return <CheckCircle2 className="w-12 h-12 text-green-600" />;
      case 'medium': return <AlertCircle className="w-12 h-12 text-amber-600" />;
      case 'high': return <Info className="w-12 h-12 text-red-600" />;
      default: return null;
    }
  };

  const getRiskLevelText = (level: string) => {
    switch (level) {
      case 'low': return t('lowRisk');
      case 'medium': return t('mediumRisk');
      case 'high': return t('highRisk');
      default: return level;
    }
  };

  const getHealthScore = (riskScore: number) => {
    const score = 100 - riskScore;
    return Math.max(0, Math.min(100, Math.round(score)));
  };

  const summarizeAssessment = async () => {
    const token = getToken();
    if (!token) {
      setAssessmentSummaryError('Please sign in again before generating a summary.');
      return;
    }
    if (!riskResult) return;

    setAssessmentSummaryLoading(true);
    setAssessmentSummaryError('');
    setAssessmentSummary('');

    const researchModel = riskResult.researchModel?.status === 'available' && researchPrediction
      ? {
          modelVersion: researchPrediction.modelVersion,
          predictedLevel: researchPrediction.riskLevel,
          classProbabilities: researchPrediction.riskProbabilities,
          topShapFactors: significantShapContributions.slice(0, 6).map(item => ({
            feature: getReadableResearchFeatureLabel(item.feature),
            value: item.value,
          })),
          trainingRangeFlags: researchPrediction.trainingRangeFlags || [],
        }
      : undefined;

    const payload = {
      level: riskResult.result.level,
      score: riskResult.result.score,
      careStage: riskResult.careStage,
      weekPregnant: riskResult.pregnancyWeek,
      postpartumDay: riskResult.postpartumDay,
      vitalValues: riskResult.vitals ? {
        age: riskResult.vitals.age,
        systolicBP: riskResult.vitals.systolicBP,
        diastolicBP: riskResult.vitals.diastolicBP,
        bloodSugar: riskResult.vitals.bloodSugar,
        bodyTemp: riskResult.vitals.bodyTemp,
        heartRate: riskResult.vitals.heartRate,
      } : undefined,
      measurementFlags: riskResult.result.measurementFlags,
      keyFactors: riskResult.result.factors,
      symptomContributions: riskResult.result.symptomContributions,
      historyContributions: riskResult.result.historyContributions,
      recommendations: riskResult.result.recommendations,
      researchModel,
    };

    try {
      const response = await fetch(`${API_BASE_URL}/risk-assessment/summarize`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await response.json() as { summary?: string; error?: string };
      if (!response.ok) throw new Error(data.error || 'Unable to generate the plain-language summary.');
      setAssessmentSummary(data.summary || '');
    } catch (error) {
      setAssessmentSummaryError(error instanceof Error ? error.message : 'Unable to generate the plain-language summary.');
    } finally {
      setAssessmentSummaryLoading(false);
    }
  };

  const latestAssessment = riskResult || pastAssessments[0] || null;
  const researchPrediction = riskResult?.researchModel?.prediction;
  const shapContributions = researchPrediction?.predictedClassShap.contributions ?? [];
  const significantShapContributions = [...shapContributions]
    .filter(item => Math.abs(item.value) >= 0.05)
    .sort((first, second) => Math.abs(second.value) - Math.abs(first.value));
  const topShapContributions = significantShapContributions.slice(0, 6);
  const remainingShapContributions = significantShapContributions.slice(6);
  const pushedUpShapContributions = topShapContributions.filter(item => item.value > 0);
  const pushedDownShapContributions = topShapContributions.filter(item => item.value < 0);
  const noEffectShapCount = shapContributions.filter(item => Math.abs(item.value) < 0.05).length;
  const latestHealthScore = latestAssessment ? getHealthScore(latestAssessment.result.score) : null;
  const isPostpartumCare = latestAssessment?.careStage === 'postpartum';
  const pregnancyWeekValue = isPostpartumCare ? undefined : latestAssessment?.pregnancyWeek;
  const pregnancyProgress = pregnancyWeekValue
    ? Math.min(100, Math.max(0, (pregnancyWeekValue / 40) * 100))
    : 0;
  const weeksLeft = pregnancyWeekValue ? Math.max(0, 40 - pregnancyWeekValue) : 36;

  const assessmentTrendData = pastAssessments
    .slice(0, 8)
    .reverse()
    .map((assessment, index) => ({
      name: assessment.careStage === 'postpartum'
        ? `PPD${assessment.postpartumDay ?? ''}`
        : assessment.careStage === 'delivery'
          ? 'Delivery'
          : assessment.pregnancyWeek ? `W${assessment.pregnancyWeek}` : `Rec ${index + 1}`,
      score: assessment.result.score,
      level: assessment.result.level,
    }));

  return (
    <div className="min-h-screen">
      {/* Hero */}
      <section className="py-16 bg-mamacare-dark-grey">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h1 className="font-display text-4xl sm:text-5xl font-bold text-white mb-4">
              {t('checkRisk')}
            </h1>
            <p className="text-lg text-white/70 max-w-2xl mx-auto">
              {t('assessmentSubtitle')}
            </p>
          </div>
        </div>
      </section>

      {/* Assessment Form */}
      <section className="py-16 bg-mamacare-cream">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12">
            {/* Form */}
            <Card className="glassmorphism-dark bg-mamacare-dark-grey/90 border-none">
              <CardContent className="p-8">
                <h2 className="font-display text-2xl font-bold text-white mb-6">Enter Your Vitals</h2>
                {user?.role === 'data_entry' && (
                  <div className="mb-6 space-y-2">
                    <Label className="text-white">Patient</Label>
                    <select value={selectedPatientId} onChange={(event) => { setSelectedPatientId(event.target.value); setAssessmentError(null); }} className="w-full rounded-md border border-white/20 bg-white px-3 py-2 text-gray-900" required>
                      <option value="" className="text-black">Select a registered patient</option>
                      {patients.map(patient => <option key={patient.id} value={patient.id} className="text-black">{patient.patientId} - {patient.name}</option>)}
                    </select>
                  </div>
                )}
                <div className="grid sm:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label className="text-white flex items-center gap-2">
                      <User className="w-4 h-4" /> {t('age')}
                    </Label>
                    <Input
                      type="number"
                      placeholder="e.g., 28"
                      value={formData.age}
                      onChange={(e) => handleInputChange('age', e.target.value)}
                      className="bg-white border-white/20 text-gray-900 placeholder:text-gray-500"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-white flex items-center gap-2">Stage of care</Label>
                    <select value={formData.careStage} onChange={(event) => handleInputChange('careStage', event.target.value)} className="w-full rounded-md border border-white/20 bg-white px-3 py-2 text-gray-900">
                      <option value="antenatal">Pregnancy care (trimester)</option>
                      <option value="delivery">Delivery care</option>
                      <option value="postpartum">Postpartum care</option>
                    </select>
                  </div>
                  {formData.careStage !== 'postpartum' && <div className="space-y-2">
                    <Label className="text-white flex items-center gap-2">
                      <Calendar className="w-4 h-4" /> {formData.careStage === 'delivery' ? 'Weeks pregnant at delivery' : 'Weeks pregnant'}
                    </Label>
                    <Input
                      type="number"
                      min="1"
                      placeholder="e.g., 24"
                      value={formData.pregnancyWeek}
                      onChange={(e) => handleInputChange('pregnancyWeek', e.target.value)}
                      className="bg-white border-white/20 text-gray-900 placeholder:text-gray-500"
                    />
                  </div>}
                  {formData.careStage === 'postpartum' && <div className="space-y-2">
                    <Label className="text-white flex items-center gap-2"><Calendar className="w-4 h-4" /> Days since delivery</Label>
                    <Input type="number" min="0" step="1" placeholder="e.g., 7" value={formData.postpartumDay} onChange={(event) => handleInputChange('postpartumDay', event.target.value)} className="bg-white border-white/20 text-gray-900 placeholder:text-gray-500" />
                  </div>}
                  <div className="space-y-2">
                    <Label className="text-white flex items-center gap-2">
                      <Heart className="w-4 h-4" /> {t('systolicBP')}
                    </Label>
                    <Input
                      type="number"
                      placeholder="e.g., 120"
                      value={formData.systolicBP}
                      onChange={(e) => handleInputChange('systolicBP', e.target.value)}
                      className="bg-white border-white/20 text-gray-900 placeholder:text-gray-500"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-white flex items-center gap-2">
                      <Heart className="w-4 h-4" /> {t('diastolicBP')}
                    </Label>
                    <Input
                      type="number"
                      placeholder="e.g., 80"
                      value={formData.diastolicBP}
                      onChange={(e) => handleInputChange('diastolicBP', e.target.value)}
                      className="bg-white border-white/20 text-gray-900 placeholder:text-gray-500"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-white flex items-center gap-2">
                      <Droplets className="w-4 h-4" /> {t('bloodSugar')}
                    </Label>
                    <Input
                      type="number"
                      step="0.1"
                      placeholder="e.g., 7.0"
                      value={formData.bloodSugar}
                      onChange={(e) => handleInputChange('bloodSugar', e.target.value)}
                      className="bg-white border-white/20 text-gray-900 placeholder:text-gray-500"
                    />
                    <select value={formData.bloodSugarUnit} onChange={(e) => handleInputChange('bloodSugarUnit', e.target.value)} className="w-full rounded-md border border-white/20 bg-white px-3 py-2 text-gray-900">
                      <option value="mmol/L" className="text-black">mmol/L</option>
                      <option value="mg/dL" className="text-black">mg/dL</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-white flex items-center gap-2">
                      <Thermometer className="w-4 h-4" /> {t('bodyTemp')}
                    </Label>
                    <Input
                      type="number"
                      step="0.1"
                      placeholder="e.g., 37.0"
                      value={formData.bodyTemp}
                      onChange={(e) => handleInputChange('bodyTemp', e.target.value)}
                      className="bg-white border-white/20 text-gray-900 placeholder:text-gray-500"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-white flex items-center gap-2">
                      <Clock className="w-4 h-4" /> {t('heartRate')}
                    </Label>
                    <Input
                      type="number"
                      placeholder="e.g., 75"
                      value={formData.heartRate}
                      onChange={(e) => handleInputChange('heartRate', e.target.value)}
                      className="bg-white border-white/20 text-gray-900 placeholder:text-gray-500"
                    />
                  </div>
                </div>

                {/* Previous Pregnancy History */}
                <div className="mt-8 border-t border-white/10 pt-6">
                  <Label className="text-white text-lg">Previous Pregnancy History, Outcomes and Complications</Label>
                  <p className="text-white/60 text-sm mt-2 mb-4">Select all that apply. “Previous multiple pregnancy” records twins, triplets, or more; “Previous pregnancy with multiple births” records two or more babies delivered from one pregnancy. The latter does not specify whether the babies were liveborn. This information supports screening and does not replace professional medical evaluation.</p>
                  <div className="space-y-4">
                    {historyGroups.map(group => {
                      const selectedValues = getHistoryValues(group.key);
                      return <div key={group.key} className="space-y-2">
                        <Label className="text-white/90">{group.label}</Label>
                        <select value="" onChange={(event) => addHistoryValue(group.key, event.target.value)} className="w-full rounded-md border border-white/20 bg-white px-3 py-2 text-gray-900">
                          <option value="" className="text-black">Select an option...</option>
                          {group.options.map(option => <option key={option} value={option} className="text-black">{option}</option>)}
                        </select>
                        {selectedValues.length > 0 && <div className="flex flex-wrap gap-2">{selectedValues.map(option => <span key={option} className="inline-flex items-center gap-1 rounded-full bg-mamacare-coral px-3 py-1 text-xs text-white">{option}<button type="button" aria-label={`Remove ${option}`} onClick={() => removeHistoryValue(group.key, option)}><X className="h-3 w-3" /></button></span>)}</div>}
                      </div>;
                    })}
                  </div>
                  <div className="mt-6 border-t border-white/10 pt-4">
                    <Label className="text-white/90">Previous Pregnancy History Details</Label>
                    <p className="text-white/60 text-xs mt-1">These counts summarize the history; they are not outcome selections.</p>
                    <div className="grid sm:grid-cols-2 gap-3 mt-3">
                      {([['gravida', 'Gravida (number of pregnancies, including this one)'], ['para', 'Para (number of pregnancies reaching birth/viability; not number of babies)'], ['liveBirths', 'Number of previous live births'], ['pregnancyLosses', 'Number of previous pregnancy losses'], ['previousCesareanSections', 'Number of previous Caesarean sections']] as const).map(([field, label]) => (
                        <div key={field} className="space-y-1"><Label className="text-white/80 text-xs">{label}</Label><Input type="number" min="0" value={previousPregnancyHistory[field] ?? ''} onChange={(event) => updateHistoryCount(field, event.target.value)} className="bg-white border-white/20 text-gray-900 placeholder:text-gray-500" /></div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Current Symptoms */}
                <div className="mt-8">
                  <Label className="text-white flex items-center gap-2 mb-4">
                    <Activity className="w-4 h-4" /> {t('currentSymptoms') || 'Current Symptoms'}
                  </Label>
                  <p className="text-white/60 text-sm mb-3">{t('selectSymptoms') || 'Select any symptoms you are currently experiencing'}</p>
                  <div className="flex flex-wrap gap-2">
                    {symptomsList.map((symptom) => (
                      <button
                        key={symptom}
                        type="button"
                        onClick={() => toggleSymptom(symptom)}
                        className={`px-3 py-2 rounded-full text-sm font-medium transition-all ${
                          selectedSymptoms.includes(symptom)
                            ? 'bg-mamacare-coral text-white'
                            : 'bg-white/10 text-white/70 hover:bg-white/20'
                        }`}
                      >
                        {symptom}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Additional Notes */}
                <div className="mt-6">
                  <Label className="text-white flex items-center gap-2 mb-2">
                    <FileText className="w-4 h-4" /> {t('additionalNotes') || 'Additional Notes'}
                  </Label>
                  <textarea
                    value={additionalNotes}
                    onChange={(e) => { setAdditionalNotes(e.target.value); setAssessmentError(null); }}
                    placeholder="Add any additional information about your condition..."
                    className="w-full px-4 py-3 bg-white border border-white/20 rounded-lg text-gray-900 placeholder:text-gray-500 resize-none"
                    rows={3}
                  />
                </div>

                <Button
                  onClick={assessRisk}
                  disabled={isAssessing}
                  className="w-full mt-8 bg-mamacare-coral hover:bg-mamacare-coral-dark text-white py-6 text-lg rounded-xl"
                >
                  {isAssessing ? (
                    <span className="flex items-center gap-2">
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      {t('analyzing')}
                    </span>
                  ) : (
                    <span className="flex items-center gap-2">
                      <Activity className="w-5 h-5" />
                      {t('getAssessment')}
                    </span>
                  )}
                </Button>
                {draftNotice && <p role="status" className="mt-3 rounded-lg bg-white/10 p-3 text-sm text-white/80">{draftNotice}</p>}
                {assessmentError && <div role="alert" className="mt-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">{assessmentError}</div>}
              </CardContent>
            </Card>

            {/* Results */}
            <div className="space-y-6">
              {riskResult ? (
                <Card className={`border-2 ${getRiskColor(riskResult.result.level)}`}>
                  <CardContent className="p-8">
                    {(riskResult.result.urgentSymptoms || []).length > 0 && <div className="mb-6 rounded-lg border-2 border-red-300 bg-red-100 p-4 text-red-900"><p className="font-bold">Seek immediate professional medical care</p><p className="text-sm mt-1">Urgent symptom(s) selected: {riskResult.result.urgentSymptoms?.join(', ')}. This warning applies regardless of the screening score.</p></div>}
                    <div className="mb-6">
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full border-violet-300 text-violet-800 hover:bg-violet-50"
                        onClick={summarizeAssessment}
                        disabled={assessmentSummaryLoading}
                      >
                        {assessmentSummaryLoading ? (
                          <span className="flex items-center gap-2">
                            <span className="h-4 w-4 animate-spin rounded-full border-2 border-violet-200 border-t-violet-700" />
                            Generating summary…
                          </span>
                        ) : assessmentSummary
                          ? 'Regenerate Summary'
                          : 'Summarize This Assessment'}
                      </Button>
                      {assessmentSummaryError && (
                        <div role="alert" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                          {assessmentSummaryError}
                        </div>
                      )}
                      {assessmentSummary && (
                        <div className="relative mt-3 rounded-lg border border-violet-200 bg-violet-50/60 p-4">
                          <button
                            type="button"
                            aria-label="Close plain-language summary"
                            className="absolute right-2 top-2 rounded p-1 text-violet-700 hover:bg-violet-100"
                            onClick={() => setAssessmentSummary('')}
                          >
                            <X className="h-4 w-4" />
                          </button>
                          <p className="pr-8 text-sm font-semibold text-violet-900">Plain-Language Summary</p>
                          <div className="mt-2 whitespace-pre-line text-sm text-gray-800">{assessmentSummary}</div>
                          <p className="mt-3 text-xs text-gray-600">Generated summary — not a medical diagnosis. The rule-based result above remains authoritative.</p>
                        </div>
                      )}
                    </div>
                    {canViewResearchModel && riskResult.researchModel && <div className="mb-6 rounded-lg border border-violet-300 bg-violet-50 p-4">
                      <p className="font-semibold">Experimental LightGBM / SHAP shadow result</p>
                      {riskResult.researchModel.status === 'available' && researchPrediction ? <>
                        <div className="mt-2 rounded-lg border border-violet-200 bg-white/70 p-3">
                          <p className="text-sm">Predicted class: <span className="font-semibold capitalize">{researchPrediction.riskLevel}</span></p>
                          <p className="mt-1 text-xs text-gray-600">{researchPrediction.modelVersion}</p>
                          <p className="mt-2 text-sm">
                            low {(researchPrediction.riskProbabilities.low * 100).toFixed(1)}% · medium {(researchPrediction.riskProbabilities.medium * 100).toFixed(1)}% · high {(researchPrediction.riskProbabilities.high * 100).toFixed(1)}%
                          </p>
                          <p className="mt-1 text-xs text-gray-600">Research-only dataset-label output, not a clinical risk probability or diagnosis; the active rule-based result remains authoritative.</p>
                        </div>
                        {researchPrediction.trainingRangeAssessment === 'unavailable'
                          ? <p className="mt-2 text-xs text-amber-800">This model artifact has no recorded training-data ranges, so out-of-training-range inputs cannot be identified.</p>
                          : (researchPrediction.trainingRangeFlags || []).length > 0
                            ? <p className="mt-2 text-xs text-amber-800">Outside observed training ranges (not clinical reference ranges): {researchPrediction.trainingRangeFlags?.map(item => `${item.feature}=${item.value} [${item.trainingMinimum}–${item.trainingMaximum}]`).join('; ')}. Model output may extrapolate.</p>
                            : null}
                        <div className="mt-3">
                          <p className="text-sm font-medium">Top key drivers</p>
                          {topShapContributions.length > 0 ? (
                            <div className="mt-2 grid gap-3 md:grid-cols-2">
                              <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
                                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Pushed score up (+)</p>
                                <div className="mt-2 space-y-1">
                                  {pushedUpShapContributions.length > 0
                                    ? pushedUpShapContributions.map(item => (
                                        <p key={item.feature} className="flex justify-between gap-3 text-sm">
                                          <span>{getReadableResearchFeatureLabel(item.feature)}</span>
                                          <span className="shrink-0 font-medium text-emerald-800">+{item.value.toFixed(3)}</span>
                                        </p>
                                      ))
                                    : <p className="text-xs text-gray-500">No significant upward drivers</p>}
                                </div>
                              </div>
                              <div className="rounded-lg border border-slate-200 bg-white/60 p-3">
                                <p className="text-xs font-semibold uppercase tracking-wide text-slate-700">Pushed score down (−)</p>
                                <div className="mt-2 space-y-1">
                                  {pushedDownShapContributions.length > 0
                                    ? pushedDownShapContributions.map(item => (
                                        <p key={item.feature} className="flex justify-between gap-3 text-sm">
                                          <span>{getReadableResearchFeatureLabel(item.feature)}</span>
                                          <span className="shrink-0 font-medium text-slate-700">{item.value.toFixed(3)}</span>
                                        </p>
                                      ))
                                    : <p className="text-xs text-gray-500">No significant downward drivers</p>}
                                </div>
                              </div>
                            </div>
                          ) : (
                            <p className="mt-2 text-xs text-gray-600">No factors crossed the 0.050 significance threshold.</p>
                          )}
                          <p className="mt-2 text-xs text-gray-500">SHAP baseline raw score: {researchPrediction.predictedClassShap.baselineRawScore.toFixed(3)}</p>
                        </div>
                        <button
                          type="button"
                          className="mt-3 w-full rounded-md border border-violet-200 bg-white/70 px-3 py-2 text-left text-sm font-medium text-violet-800 hover:bg-white"
                          aria-expanded={showFullShapAudit}
                          onClick={() => setShowFullShapAudit(current => !current)}
                        >
                          {showFullShapAudit
                            ? 'Hide full SHAP factor audit'
                            : `View all ${shapContributions.length} SHAP factors (${noEffectShapCount} had no effect)`}
                        </button>
                        {showFullShapAudit && (
                          <div className="mt-2 rounded-lg border border-violet-200 bg-white/60 p-3">
                            {remainingShapContributions.length > 0 ? (
                              <div className="space-y-1">
                                {remainingShapContributions.map(item => (
                                  <p key={item.feature} className="flex justify-between gap-3 text-sm">
                                    <span>{getReadableResearchFeatureLabel(item.feature)}</span>
                                    <span className={`shrink-0 font-medium ${item.value > 0 ? 'text-emerald-800' : 'text-slate-700'}`}>
                                      {item.value > 0 ? '+' : ''}{item.value.toFixed(3)}
                                    </span>
                                  </p>
                                ))}
                              </div>
                            ) : (
                              <p className="text-xs text-gray-600">No additional significant factors.</p>
                            )}
                            {noEffectShapCount > 0 && (
                              <p className="mt-3 border-t border-violet-100 pt-2 text-xs text-gray-500">
                                {noEffectShapCount} features did not shift the score (0.000)
                              </p>
                            )}
                          </div>
                        )}
                      </> : <p className="mt-1 text-sm">{riskResult.researchModel.status === 'disabled' ? 'The research model service is not configured.' : 'The research model service is currently unavailable.'}</p>}
                      <p className="mt-2 text-xs text-gray-600">Research-only prediction of the supplied dataset label; not clinically validated. {researchPrediction?.inputScope === 'x1-x8' ? 'This candidate uses x1-x6 vital signs, x7 previous-pregnancy history, and x8 current symptoms.' : 'The currently active research model uses x1-x6 vital signs; x7 previous-pregnancy history and x8 current symptoms are not included in that model.'} The active rule-based result above remains authoritative.</p>
                      <p className="mt-1 text-xs text-gray-600">This explanation is assembled from the existing result in the app; no Gemini or other language-model request is made.</p>
                    </div>}
                    <div className="flex items-center gap-4 mb-6">
                      {getRiskIcon(riskResult.result.level)}
                      <div>
                        <p className="text-sm opacity-70">{t('riskAssessmentResult')}</p>
                        <p className="text-xs opacity-70">{riskResult.careStage === 'postpartum' ? `Postpartum care${riskResult.postpartumDay !== undefined ? ` · day ${riskResult.postpartumDay}` : ''}` : riskResult.careStage === 'delivery' ? `Delivery care${riskResult.pregnancyWeek ? ` · week ${riskResult.pregnancyWeek}` : ''}` : riskResult.pregnancyWeek ? `Pregnancy care · week ${riskResult.pregnancyWeek}` : 'Pregnancy stage not recorded'}</p>
                        <p className={`font-display text-4xl font-bold ${
                          riskResult.result.level === 'low' ? 'text-green-600' :
                          riskResult.result.level === 'medium' ? 'text-amber-600' : 'text-red-600'
                        }`}>
                          {getRiskLevelText(riskResult.result.level)}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-6">
                      <div>
                        <p className="text-sm opacity-70 mb-2">{t('confidenceScore')}</p>
                        <Progress value={riskResult.result.confidence} className="h-3" />
                        <p className="text-right text-sm mt-1">{riskResult.result.confidence.toFixed(1)}%</p>
                        <p className="text-xs text-gray-500">A rule-engine display metric, not a calibrated probability or clinical certainty.</p>
                      </div>

                      <div>
                        <p className="text-sm opacity-70 mb-2">{t('keyFactors')}</p>
                        <div className="space-y-2">
                          {riskResult.result.factors.map((factor, idx) => (
                            <p key={idx} className="text-sm p-2 bg-white/50 rounded">{factor}</p>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-200 p-4">
                        <p className="text-sm font-semibold mb-2">Previous Pregnancy History Considered</p>
                        {riskResult.previousPregnancyHistory && (riskResult.previousPregnancyHistory.outcomes.length + riskResult.previousPregnancyHistory.deliveryMethods.length + riskResult.previousPregnancyHistory.complications.length > 0 || riskResult.previousPregnancyHistory.unknown) ? <p className="text-sm text-gray-700">{[...riskResult.previousPregnancyHistory.outcomes, ...riskResult.previousPregnancyHistory.deliveryMethods, ...riskResult.previousPregnancyHistory.complications].join(', ') || 'Unknown previous pregnancy history'}</p> : <p className="text-sm text-gray-500">No previous pregnancy history recorded.</p>}
                      </div>

                      <Button variant="outline" className="w-full" onClick={() => downloadAssessmentReport([riskResult], user?.name || 'Patient')}>
                        <Download className="w-4 h-4 mr-2" /> Download this assessment as PDF
                      </Button>

                      <div className="rounded-lg border border-slate-200 p-4">
                        <p className="text-sm font-semibold mb-3">Factors Contributing to This Assessment</p>
                        <p className="mb-3 text-xs text-gray-600">The active screening rules add the points shown below. Pregnancy-stage points may also be included when its configured week rule applies. These are screening signals, not probabilities or proof of cause. This explanation uses the existing assessment response; no external AI service is called.</p>
                        <p className="text-xs font-semibold uppercase text-gray-500">Current vital signs</p>
                        {(riskResult.result.vitalContributions || []).filter(item => item.contribution > 0).map(item => <p key={item.feature} className="text-sm mt-1">{item.label}: +{item.contribution} points — {item.reason}</p>)}
                        {(riskResult.result.measurementFlags || []).length > 0 && <div className="mt-3 rounded bg-amber-50 p-3">
                          <p className="text-xs font-semibold uppercase text-amber-900">Measurements outside configured screening thresholds</p>
                          {riskResult.result.measurementFlags?.map(item => <p key={item.feature} className="text-sm text-amber-900">{item.label}: {item.value} {item.unit} — {item.reason}</p>)}
                          <p className="mt-1 text-xs text-amber-800">These are screening flags, not diagnoses or universal normal ranges; interpret with measurement timing and clinical context.</p>
                        </div>}
                        <p className="text-xs font-semibold uppercase text-gray-500 mt-3">Previous pregnancy history</p>
                        {(riskResult.result.historyContributions || []).map(item => <p key={item.feature} className="text-sm mt-1">{item.label}: +{item.contribution} points — {item.reason}</p>)}
                        <p className="text-xs font-semibold uppercase text-gray-500 mt-3">Current symptoms</p>
                        {(riskResult.result.symptomContributions || []).filter(item => item.contribution > 0).map(item => <p key={item.symptom} className="text-sm mt-1">{item.symptom}: +{item.contribution} points — {item.reason}</p>)}
                        <p className="text-xs font-semibold uppercase text-gray-500 mt-3">How the screening level is assigned</p>
                        {(riskResult.result.urgentSymptoms || []).length > 0
                          ? <p className="text-sm mt-1">An urgent symptom triggers the high screening level regardless of the score.</p>
                          : <p className="text-sm mt-1">Score {riskResult.result.score}: high at 60 or more, medium at 30–59, and low below 30.</p>}
                        <p className="text-xs text-gray-500 mt-3">The rule-based screening can use recorded vital signs, history and symptoms. {researchPrediction?.inputScope === 'x1-x8' ? 'The active research candidate also uses x7 previous-pregnancy history and x8 current symptoms.' : 'The active research model uses only x1-x6; x7 and x8 are excluded.'}</p>
                      </div>

                      <div className="rounded-lg border border-red-200 bg-red-50/50 p-4">
                        <p className="text-sm font-semibold mb-2">Risk categories indicated by this assessment</p>
                        {(riskResult.result.riskCategories || []).length > 0 ? riskResult.result.riskCategories?.map((category) => (
                          <div key={category.name} className="mb-3 last:mb-0">
                            <p className="text-sm font-semibold text-red-800">{category.name} <span className="font-normal">| {category.status}</span></p>
                            {category.evidence.map((evidence) => <p key={evidence} className="text-sm text-gray-700">{evidence}</p>)}
                            {category.note && <p className="text-xs text-gray-500 mt-1">{category.note}</p>}
                          </div>
                        )) : <p className="text-sm text-gray-500">No specific risk category indicated by the recorded thresholds.</p>}
                      </div>

                      <div className="grid md:grid-cols-2 gap-4">
                        <div className="rounded-lg bg-white/50 p-4">
                          <p className="text-sm font-semibold mb-2">Vital drivers</p>
                          {(riskResult.result.vitalContributions || []).length > 0 ? riskResult.result.vitalContributions?.map((item) => (
                            <p key={item.feature} className="text-sm mb-1">{item.label}: +{item.contribution} ({item.value} {item.unit})</p>
                          )) : <p className="text-sm text-gray-500">No abnormal vital contribution detected.</p>}
                        </div>
                        <div className="rounded-lg bg-white/50 p-4">
                          <p className="text-sm font-semibold mb-2">Symptoms and vitals</p>
                          {(riskResult.result.correlations || []).length > 0 ? riskResult.result.correlations?.map((item, index) => (
                            <p key={`${item.symptom}-${item.vital}-${index}`} className="text-sm mb-1">{item.symptom} + {item.vitalLabel} ({item.vitalValue} {item.vitalUnit}): {item.relationship}</p>
                          )) : <p className="text-sm text-gray-500">No symptom-vital correlation recorded.</p>}
                        </div>
                        {canEnterPreviousHistory && <div className="rounded-lg bg-white/50 p-4">
                          <p className="text-sm font-semibold mb-2">Previous history, vitals and symptoms</p>
                          {(riskResult.result.historyCorrelations || []).length > 0 ? riskResult.result.historyCorrelations?.map((item, index) => (
                            <p key={`${item.history}-${item.vital}-${index}`} className="text-sm mb-1">{item.historyLabel} + {item.vitalLabel} ({item.vitalValue} {item.vitalUnit}): {item.relationship}</p>
                          )) : <p className="text-sm text-gray-500">No previous-history and vital correlation recorded.</p>}
                          {(riskResult.result.correlations || []).length > 0 && <p className="text-xs text-gray-500 mt-2">Current symptom correlations are shown alongside this history review.</p>}
                        </div>}
                      </div>
                      <div className="rounded-lg border border-slate-200 p-4">
                        <p className="text-sm font-semibold">Clinical monitoring</p>
                        <p className="text-sm mt-1">{riskResult.result.alertStatus || 'Routine Monitoring'}{riskResult.result.deltaRisk !== null && riskResult.result.deltaRisk !== undefined ? ` | Risk change: ${riskResult.result.deltaRisk > 0 ? '+' : ''}${riskResult.result.deltaRisk}` : ' | Baseline observation'}</p>
                      </div>

                      <div>
                        <p className="text-sm opacity-70 mb-2">{t('recommendations')}</p>
                        <ul className="space-y-2">
                          {riskResult.result.recommendations.map((rec, idx) => (
                            <li key={idx} className="flex items-start gap-2 text-sm">
                              <ArrowRight className="w-4 h-4 mt-0.5 flex-shrink-0" />
                              {rec}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <Card className="bg-white border-none shadow-lg">
                  <CardContent className="p-8 text-center">
                    <Activity className="w-16 h-16 text-mamacare-coral mx-auto mb-4" />
                    <p className="text-lg text-gray-600">
                      Enter your vitals and click &quot;Get Assessment&quot; to see your risk level
                    </p>
                    <div className="mt-6 p-4 bg-mamacare-champagne/30 rounded-lg">
                      <p className="text-sm text-gray-600">
                        <strong>Normal Ranges:</strong><br />
                        Blood Pressure: 90-120/60-80 mmHg<br />
                        Blood Sugar: 4-7 mmol/L<br />
                        Heart Rate: 60-100 bpm<br />
                        Temperature: 36.5-37.5°C
                      </p>
                    </div>
                  </CardContent>
                </Card>
              )}

              <Card className="bg-white border-none shadow-lg">
                <CardContent className="p-6 space-y-6">
                  <div className="rounded-3xl bg-gradient-to-r from-emerald-500 via-lime-400 to-emerald-300 p-6 text-white overflow-hidden shadow-lg">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm uppercase tracking-[0.2em] text-white/80">Pregnancy Journey</p>
                        <h2 className="mt-3 text-3xl font-bold">
                          {isPostpartumCare ? 'Postpartum care' : pregnancyWeekValue ? `Week ${pregnancyWeekValue}` : 'Track your pregnancy progress'}
                        </h2>
                        <p className="mt-2 max-w-2xl text-sm text-white/90">
                          {isPostpartumCare
                            ? 'Continue recording postpartum assessments and symptoms for care-team review.'
                            : pregnancyWeekValue
                            ? `${weeksLeft} weeks until your expected due date.`
                            : 'Add your pregnancy week above to see personalized journey insights and progress.'}
                        </p>
                      </div>
                      <div className="rounded-full bg-white/10 px-4 py-3 text-sm font-semibold">
                        {isPostpartumCare
                          ? `Postpartum${latestAssessment?.postpartumDay !== undefined ? ` · day ${latestAssessment.postpartumDay}` : ''}`
                          : pregnancyWeekValue ? `${pregnancyProgress.toFixed(0)}% complete` : 'Awaiting week data'}
                      </div>
                    </div>

                    {!isPostpartumCare && <div className="mt-6 rounded-full bg-white/20 p-1">
                      <div className="h-3 rounded-full bg-white/90 transition-all" style={{ width: `${pregnancyProgress}%` }} />
                    </div>}
                  </div>

                  <div className="grid lg:grid-cols-3 gap-4">
                    <div className="rounded-3xl bg-slate-50 p-5 shadow-sm">
                      <p className="text-sm text-gray-500">Latest Health Check</p>
                      <p className="mt-3 text-2xl font-semibold text-gray-900">
                        {latestAssessment ? `${latestHealthScore} pts` : '--'}
                      </p>
                      <span className={`mt-3 inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                        latestAssessment?.result.level === 'low' ? 'bg-emerald-100 text-emerald-800' :
                        latestAssessment?.result.level === 'medium' ? 'bg-amber-100 text-amber-800' :
                        latestAssessment?.result.level === 'high' ? 'bg-red-100 text-red-800' :
                        'bg-gray-100 text-gray-600'
                      }`}>
                        {latestAssessment ? getRiskLevelText(latestAssessment.result.level) : 'No assessment yet'}
                      </span>
                    </div>
                    <div className="rounded-3xl bg-slate-50 p-5 shadow-sm">
                      <p className="text-sm text-gray-500">Health Score</p>
                      <p className="mt-3 text-2xl font-semibold text-gray-900">
                        {latestAssessment ? `${latestHealthScore} / 100` : '--'}
                      </p>
                      <p className="mt-3 text-sm text-gray-500">Higher score means lower risk and healthier vitals.</p>
                    </div>
                    <div className="rounded-3xl bg-slate-50 p-5 shadow-sm">
                      <p className="text-sm text-gray-500">Pregnancy Week</p>
                      <p className="mt-3 text-2xl font-semibold text-gray-900">
                        {pregnancyWeekValue ? `Week ${pregnancyWeekValue}` : '--'}
                      </p>
                      <p className="mt-3 text-sm text-gray-500">
                        {pregnancyWeekValue ? `${weeksLeft} weeks remaining` : 'Add your week above to begin.'}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-3xl bg-slate-50 p-5 shadow-sm">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2 text-gray-900">
                        <TrendingUp className="w-5 h-5 text-mamacare-coral" />
                        <p className="font-semibold">Risk Score Trend</p>
                      </div>
                      <div className="flex items-center gap-3"><p className="text-sm text-gray-500">{pastAssessments.length} records</p>{pastAssessments.length > 0 && <Button variant="outline" size="sm" onClick={() => downloadAssessmentReport(pastAssessments, user?.name || 'Patient')}><Download className="w-4 h-4 mr-2" />PDF history</Button>}</div>
                    </div>

                    {assessmentTrendData.length > 0 ? (
                      <ChartContainer
                        config={{ score: { label: 'Risk Score', color: '#ec4899' } }}
                        className="h-64"
                      >
                        <LineChart data={assessmentTrendData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                          <XAxis dataKey="name" axisLine={false} tickLine={false} />
                          <YAxis allowDecimals={false} axisLine={false} tickLine={false} />
                          <ChartTooltip />
                          <ChartLegend verticalAlign="top" />
                          <Line type="monotone" dataKey="score" stroke="var(--color-score)" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                        </LineChart>
                      </ChartContainer>
                    ) : (
                      <div className="rounded-3xl border border-dashed border-gray-200 p-10 text-center text-gray-500">
                        No history yet. Complete assessments to see progress and retrogression.
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 max-h-48 overflow-auto">
                    {pastAssessments.slice(0, 5).map((assessment, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <div className="flex items-center gap-3">
                          <Calendar className="w-4 h-4 text-gray-400" />
                          <div>
                            <p className="text-sm text-gray-600">
                              {new Date(assessment.timestamp).toLocaleDateString()}
                            </p>
                            {assessment.pregnancyWeek && (
                              <p className="text-xs text-gray-400">Week {assessment.pregnancyWeek}</p>
                            )}
                            {assessment.careStage === 'postpartum' && <p className="text-xs text-gray-400">Postpartum{assessment.postpartumDay !== undefined ? ` · day ${assessment.postpartumDay}` : ''}</p>}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-medium">Score: {assessment.result.score}</span>
                          <span className={`px-2 py-1 rounded-full text-xs ${
                            assessment.result.level === 'low' ? 'bg-green-100 text-green-700' :
                            assessment.result.level === 'medium' ? 'bg-amber-100 text-amber-700' :
                            'bg-red-100 text-red-700'
                          }`}>
                            {getRiskLevelText(assessment.result.level)}
                          </span>
                          <Button variant="ghost" size="sm" aria-label="Download assessment PDF" onClick={() => downloadAssessmentReport([assessment], user?.name || 'Patient')}><Download className="w-4 h-4" /></Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
