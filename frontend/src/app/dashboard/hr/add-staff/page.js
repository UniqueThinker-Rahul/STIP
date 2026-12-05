'use client';

import { useState, useEffect, useRef } from 'react';
import { User, CheckCircle, Calculator, X, ChevronDown, Search, ShieldCheck, AlertTriangle, Info } from 'lucide-react';
import { useRouter } from 'next/navigation';
import api from '../../../../lib/api';

const getProRata = (hireDate, year) => {
  if (!hireDate) return { months: 0, proRata: 0 };
  const dateStr = String(hireDate instanceof Date ? hireDate.toISOString() : hireDate).slice(0, 10);
  const [y, m] = dateStr.split('-').map(Number);
  if (!y || !m) return { months: 0, proRata: 0 };
  const targetYear = Number(year);
  let months;
  if (y < targetYear) months = 12;
  else if (y > targetYear) months = 0;
  else months = 13 - m;
  return { months, proRata: Number((months / 12).toFixed(3)) };
};

export default function AddNewStaff() {
  const router = useRouter();

  const [managerList, setManagerList] = useState([]);
  const [executiveList, setExecutiveList] = useState([]); // 🚨 NEW: State for the Executive List
  const [companyCodes, setCompanyCodes] = useState([]);
  const [officeLocations, setOfficeLocations] = useState([]);
  const [jobTitles, setJobTitles] = useState([]);
  const [defaultPassword, setDefaultPassword] = useState('STIP@2026');

  const [successModalOpen, setSuccessModalOpen] = useState(false);
  const [successDetail, setSuccessDetail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Universal Custom Modal State for Errors & Warnings
  const [modalConfig, setModalConfig] = useState({
    isOpen: false,
    type: 'alert', // 'error', 'warning', 'info'
    title: '',
    message: ''
  });

  const closeDialog = () => {
    setModalConfig({ ...modalConfig, isOpen: false });
  };

  const showDialog = (type, title, message) => {
    setModalConfig({
      isOpen: true,
      type,
      title,
      message
    });
  };

  // 🚨 UPGRADED: Added execId to the base form state
  const [formData, setFormData] = useState({
    fn: '', mn: '', ln: '', title: '', office: '', co: '', mgrId: '', execId: '', hire: '', empId: '', isManager: false, isExecutive: false, isSMT: false
  });

  const [openDropdown, setOpenDropdown] = useState(null);
  const [searchQueries, setSearchQueries] = useState({ mgrId: '', execId: '', title: '', office: '', co: '' });
  const dropdownRef = useRef(null);

  const fetchInitialData = async () => {
    try {
      // 🚨 UPGRADED: Fetch the active executives alongside managers
      const [mgrRes, execRes, configRes, defaultPwdRes] = await Promise.all([
        api.get('/users/managers'),
        api.get('/users/executives').catch(() => ({ data: { data: [] } })),
        api.get('/config/dropdowns').catch(() => ({ data: { data: {} } })),
        api.get('/config/default-password').catch(() => ({ data: {} }))
      ]);

      setManagerList(mgrRes.data?.data || []);
      setExecutiveList(execRes.data?.data || []); // Save to state

      const configData = configRes.data?.data || {};
      const localPwd = typeof window !== 'undefined' ? localStorage.getItem('stip_admin_default_pwd') : null;
      const backendDefaultPwd =
        defaultPwdRes.data?.data?.defaultPassword ||
        defaultPwdRes.data?.defaultPassword ||
        configData.defaultPassword ||
        localPwd ||
        'STIP@2026';
      setDefaultPassword(backendDefaultPwd);

      setCompanyCodes(configData.companyCodes || ['FSM', 'CDU', 'NAR', 'GUM']);
      setOfficeLocations(configData.officeLocations || ['Headquarters', 'Branch A', 'Branch B']);
      setJobTitles(configData.jobTitles || ['Manager', 'Analyst', 'Coordinator', 'Specialist']);

    } catch (error) {
      console.error("Failed to load initial data:", error);
    }
  };

  useEffect(() => {
    fetchInitialData();
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleInputChange = (e) => {
    const { id, value } = e.target;
    setFormData(prev => ({ ...prev, [id.replace('n', '')]: value }));
  };

  const handleSelectOption = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    setOpenDropdown(null);
    setSearchQueries(prev => ({ ...prev, [field]: '' }));
  };

  let prStr = '';
  let prColor = '';
  let prFraction = 0;
  let prMonths = 0;
  const currentYear = new Date().getFullYear();

  if (formData.hire) {
    const calc = getProRata(formData.hire, currentYear);
    prMonths = calc.months;
    prFraction = calc.proRata;

    prStr = `${prFraction.toFixed(3)} (${prMonths} / 12 months)`;
    prColor = prFraction >= 1 ? 'text-[#059669]' : prFraction >= 0.5 ? 'text-[#D97706]' : 'text-[#DC2626]';
  }

  const saveNewStaff = async () => {
    // 🚨 UPGRADED: Destructured execId
    const { fn, mn, ln, title, office, co, mgrId, execId, hire, empId, isManager, isExecutive, isSMT } = formData;

    // 🚨 UPGRADED: Validation strictly requires both Line Manager AND Executive for standard staff. 
    // If user IS an Executive, both dropdowns become optional.
    if (!fn || !ln || !title || !office || !co || !hire || !empId || (!isExecutive && !execId) || (!isManager && !isExecutive && !isSMT && !mgrId)) {
      showDialog('warning', 'Missing Information', 'Please fill in all required fields. Line Manager and Executive Oversight are required unless the staff is explicitly designated as an Executive Member.');
      return;
    }

    try {
      setIsSubmitting(true);
      const safeFirst = fn.toLowerCase().replace(/\s+/g, '');
      const safeLast = ln.toLowerCase().replace(/\s+/g, '');
      const generatedEmail = `${safeFirst}.${safeLast}@fsmpc.fm`;
      const fullFirstName = mn.trim() ? `${fn.trim()} ${mn.trim()}` : fn.trim();

      // 🚨 UPGRADED: Passed executiveTo into the creation payload
      const payload = {
        employeeId: empId.trim(),
        firstName: fullFirstName,
        lastName: ln.trim(),
        jobTitle: title.trim(),
        officeLocation: office,
        companyCode: co,
        dateOfHire: hire,
        role: isExecutive ? "EXECUTIVE" : (isSMT ? "SMT" : (isManager ? "MANAGER" : "EMPLOYEE")),
        reportingTo: isExecutive ? null : (mgrId || null),
        executiveTo: isExecutive ? null : (execId || null),
        email: generatedEmail,
        password: defaultPassword,
        isActive: true,
        prorateValue: prMonths
      };

      await api.post('/users', payload);

      setSuccessDetail(`${fullFirstName} ${ln} (${title}) added to the system with ID ${empId}. Pro-Rata: ${prFraction.toFixed(3)}.`);
      setSuccessModalOpen(true);

      if (isManager || isExecutive || isSMT) {
        fetchInitialData();
      }

      clearForm();

    } catch (error) {
      const backendMessage = error.response?.data?.message || error.message || "An error occurred while creating the employee.";
      showDialog('error', 'Server Error', backendMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  const clearForm = () => {
    setFormData({ fn: '', mn: '', ln: '', title: '', office: '', co: '', mgrId: '', execId: '', hire: '', empId: '', isManager: false, isExecutive: false, isSMT: false });
  };

  const renderSearchableDropdown = (field, options, placeholder, displayKey, valueKey = null) => {
    const isOpen = openDropdown === field;
    const query = searchQueries[field] || '';

    const filteredOptions = options.filter(opt => {
      const rawText = typeof opt === 'string' ? opt : (displayKey ? displayKey(opt) : '');
      const text = String(rawText || '');
      return text.toLowerCase().includes(query.toLowerCase());
    });

    const selectedText = formData[field]
      ? (typeof options[0] === 'string'
        ? formData[field]
        : displayKey(options.find(o => (valueKey ? o[valueKey] : o._id) === formData[field])) || placeholder)
      : placeholder;

    return (
      <div className="relative w-full" ref={isOpen ? dropdownRef : null}>
        <div
          onClick={() => setOpenDropdown(isOpen ? null : field)}
          className={`w-full px-[12px] py-[9px] border-[1.5px] rounded-[8px] text-[13px] bg-white transition-colors cursor-pointer flex justify-between items-center ${isOpen ? 'border-[#0D2B55] ring-2 ring-[#0D2B55]/10' : 'border-[#E2DDD4]'}`}
        >
          <span className={formData[field] ? "text-[#0f1923]" : "text-gray-400 truncate"}>{selectedText}</span>
          <ChevronDown className={`w-4 h-4 text-gray-500 transition-transform shrink-0 ml-2 ${isOpen ? 'rotate-180' : ''}`} />
        </div>

        {isOpen && (
          <div className="absolute z-[50] mt-1 w-full bg-white border border-[#E2DDD4] rounded-[8px] shadow-lg overflow-hidden animate-in fade-in zoom-in-95 duration-100">
            <div className="p-2 border-b border-gray-100 bg-slate-50 sticky top-0">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                <input
                  type="text"
                  autoFocus
                  placeholder="Search..."
                  value={searchQueries[field] || ''}
                  onChange={(e) => setSearchQueries(prev => ({ ...prev, [field]: e.target.value }))}
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-gray-200 rounded-md outline-none focus:border-[#0D2B55]"
                />
              </div>
            </div>

            <div className="max-h-[200px] overflow-y-auto overflow-x-hidden">
              {filteredOptions.length === 0 ? (
                <div className="p-3 text-xs text-center text-gray-500">No results found</div>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const val = typeof opt === 'string' ? opt : (valueKey ? opt[valueKey] : opt._id);
                  const display = typeof opt === 'string' ? opt : displayKey(opt);
                  const isSelected = formData[field] === val;

                  return (
                    <div
                      key={val || idx}
                      onClick={() => handleSelectOption(field, val)}
                      className={`px-3 py-2 text-[12px] cursor-pointer hover:bg-[#0D2B55] hover:text-white transition-colors truncate ${isSelected ? 'bg-blue-50 font-bold text-[#0D2B55]' : 'text-[#0f1923]'}`}
                    >
                      {display}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-[1200px] mx-auto pb-[60px] font-sans">

      {/* Header Actions */}
      <div className="flex flex-col md:flex-row md:items-start justify-between mb-[22px] gap-4">
        <div>
          <h1 className="text-[22px] font-[800] text-[#0D2B55]">+ Add New Staff</h1>
          <p className="text-[13px] text-[#6b7280] mt-[3px]">Register a new STIP-eligible employee</p>
        </div>
        <div className="flex gap-[10px] flex-wrap">
          <button
            onClick={() => router.push('/dashboard/hr/staff')}
            className="px-[18px] py-[9px] rounded-[8px] text-[13px] font-[700] cursor-pointer border-[1.5px] border-[#E2DDD4] bg-white text-[#0f1923] inline-flex items-center gap-[6px] hover:bg-slate-50 transition-colors shadow-sm"
          >
            &larr; Back to Staff
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-[16px]">

        {/* Main Form Card */}
        <div className="lg:col-span-2 bg-white border border-[#E2DDD4] rounded-[14px] overflow-hidden self-start shadow-sm">
          <div className="px-[18px] py-[14px] border-b border-[#E2DDD4] bg-[#FAF8F4] flex items-center justify-between gap-3">
            <div className="flex items-center gap-[10px]">
              <div className="w-[32px] h-[32px] rounded-[8px] bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                <User className="w-[16px] h-[16px]" />
              </div>
              <div>
                <div className="text-[13px] font-[800] text-[#0D2B55]">Employee Details</div>
                <div className="text-[11px] text-[#6b7280] mt-[1px]">All fields marked * are required</div>
              </div>
            </div>
          </div>

          <div className="p-[20px]">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-[12px] mb-[14px]">
              <div className="flex flex-col gap-[6px]">
                <label className="text-[11px] font-[800] text-[#0D2B55]">First Name <span className="text-[#DC2626]">*</span></label>
                <input
                  id="nfn" type="text" placeholder="e.g. Francis"
                  className="px-[12px] py-[9px] border-[1.5px] border-[#E2DDD4] rounded-[8px] text-[13px] outline-none focus:border-[#0D2B55] transition-colors"
                  value={formData.fn} onChange={handleInputChange}
                />
              </div>
              <div className="flex flex-col gap-[6px]">
                <label className="text-[11px] font-[800] text-[#0D2B55] flex items-center justify-between">
                  Middle Name <span className="text-[9px] text-[#6b7280] font-normal uppercase">Optional</span>
                </label>
                <input
                  id="nmn" type="text" placeholder="e.g. James"
                  className="px-[12px] py-[9px] border-[1.5px] border-[#E2DDD4] rounded-[8px] text-[13px] outline-none focus:border-[#0D2B55] transition-colors"
                  value={formData.mn} onChange={handleInputChange}
                />
              </div>
              <div className="flex flex-col gap-[6px]">
                <label className="text-[11px] font-[800] text-[#0D2B55]">Last Name <span className="text-[#DC2626]">*</span></label>
                <input
                  id="nln" type="text" placeholder="e.g. Sharma"
                  className="px-[12px] py-[9px] border-[1.5px] border-[#E2DDD4] rounded-[8px] text-[13px] outline-none focus:border-[#0D2B55] transition-colors"
                  value={formData.ln} onChange={handleInputChange}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-[12px] mb-[14px]">
              <div className="flex flex-col gap-[6px]">
                <label className="text-[11px] font-[800] text-[#0D2B55]">Job Title <span className="text-[#DC2626]">*</span></label>
                {renderSearchableDropdown('title', jobTitles, 'Search Title...', null)}
              </div>
              <div className="flex flex-col gap-[6px]">
                <label className="text-[11px] font-[800] text-[#0D2B55]">Office Station <span className="text-[#DC2626]">*</span></label>
                {renderSearchableDropdown('office', officeLocations, 'Search Office...', null)}
              </div>
              <div className="flex flex-col gap-[6px]">
                <label className="text-[11px] font-[800] text-[#0D2B55]">Company Code <span className="text-[#DC2626]">*</span></label>
                {renderSearchableDropdown('co', companyCodes, 'Select Company...', null)}
              </div>
            </div>

            {/* 🚨 UPGRADED: Added the Executive member dropdown in the same row layout */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-[12px] mb-[14px]">
              <div className="flex flex-col gap-[6px]">
                <label className="text-[11px] font-[800] text-[#0D2B55] flex justify-between items-center">
                  <span>Line Manager {!(formData.isManager || formData.isExecutive || formData.isSMT) && <span className="text-[#DC2626]">*</span>}</span>
                  {(formData.isManager || formData.isExecutive || formData.isSMT) && <span className="text-[9px] text-[#6b7280] font-normal uppercase">Optional</span>}
                </label>
                {renderSearchableDropdown('mgrId', managerList, 'Search for Manager...', (m) => {
                  if (!m) return '';
                  const fName = m.personalDetails?.firstName || m.firstName || '';
                  const lName = m.personalDetails?.lastName || m.lastName || '';
                  const isSecondary = !['MANAGER', 'HR_ADMIN', 'CEO'].includes(m.security?.role);
                  return `${fName} ${lName}${isSecondary ? ` (${m.security?.role})` : ''}`.trim();
                })}
              </div>

              <div className="flex flex-col gap-[6px]">
                <label className="text-[11px] font-[800] text-[#0D2B55] flex justify-between items-center">
                  <span>Exec Oversight {!formData.isExecutive && <span className="text-[#DC2626]">*</span>}</span>
                  {formData.isExecutive && <span className="text-[9px] text-[#6b7280] font-normal uppercase">Optional</span>}
                </label>
                {renderSearchableDropdown('execId', executiveList, 'Assign to Executive...', (m) => {
                  if (!m) return '';
                  const fName = m.personalDetails?.firstName || m.firstName || '';
                  const lName = m.personalDetails?.lastName || m.lastName || '';
                  return `${fName} ${lName}`.trim();
                })}
              </div>

              <div className="flex flex-col gap-[6px]">
                <label className="text-[11px] font-[800] text-[#0D2B55]">Last Hire Date <span className="text-[#DC2626]">*</span></label>
                <input
                  id="nhire" type="date"
                  value={formData.hire} onChange={handleInputChange}
                  className="px-[12px] py-[9px] border-[1.5px] border-[#E2DDD4] rounded-[8px] text-[13px] outline-none focus:border-[#0D2B55] transition-colors"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-[12px] mb-[20px]">
              <div className="flex flex-col gap-[6px]">
                <label className="text-[11px] font-[800] text-[#0D2B55] flex items-center">
                  Employee ID <span className="text-[#DC2626] ml-[4px]">*</span>
                  <span className="text-[9px] font-[800] bg-[#E2DDD4] text-[#6b7280] px-[6px] py-[2px] rounded-[4px] ml-[8px] uppercase">Manual Input</span>
                </label>
                <input
                  id="nempId" type="text" placeholder="e.g. FSM-1045"
                  value={formData.empId} onChange={handleInputChange}
                  className="px-[12px] py-[9px] border-[1.5px] border-[#E2DDD4] bg-white text-[#0f1923] rounded-[8px] text-[13px] outline-none focus:border-[#0D2B55] transition-colors"
                />
              </div>
              <div className="flex flex-col gap-[6px]">
                <label className="text-[11px] font-[800] text-[#0D2B55] flex items-center">
                  Pro-Rata Value <span className="text-[9px] font-[800] bg-[#E2DDD4] text-[#6b7280] px-[6px] py-[2px] rounded-[4px] ml-[8px] uppercase">Auto-calculated</span>
                </label>
                <input
                  readOnly placeholder="Calculated from hire date" value={prStr}
                  className={`px-[12px] py-[9px] border-[1.5px] border-dashed border-[#E2DDD4] bg-[#FAF8F4] rounded-[8px] text-[13px] outline-none cursor-default font-[600] ${prColor || 'text-[#6b7280]'}`}
                />
              </div>
            </div>

            <div className="flex flex-col gap-[12px] mb-[20px]">
              <div className="p-[16px] bg-[#F0F9FF] border border-[#BFDBFE] rounded-[10px]">
                <div className="flex items-center gap-[12px]">
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      checked={formData.isManager}
                      onChange={(e) => setFormData(prev => ({ ...prev, isManager: e.target.checked, isExecutive: e.target.checked ? false : prev.isExecutive, isSMT: e.target.checked ? false : prev.isSMT }))}
                    />
                    <div className="w-11 h-6 bg-white peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-[#6b7280] peer-checked:after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0D2B55] border-[1.5px] border-[#BFDBFE]"></div>
                  </label>
                  <div>
                    <div className="text-[13px] font-[800] text-[#0D2B55] flex items-center gap-[6px]">
                      <ShieldCheck className="w-[14px] h-[14px] text-[#2563EB]" /> Designate as Line Manager
                    </div>
                    <div className="text-[11px] text-[#3B82F6] leading-snug mt-[2px]">
                      If enabled, this employee will be granted Manager access and will appear in the "Line Manager" dropdown for future staff assignments.
                    </div>
                  </div>
                </div>
              </div>

              {/* Executive Member Toggle */}
              <div className="p-[16px] bg-[#FFF4F2] border border-[#FECDD3] rounded-[10px]">
                <div className="flex items-center gap-[12px]">
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      checked={formData.isExecutive}
                      onChange={(e) => setFormData(prev => ({ ...prev, isExecutive: e.target.checked, isManager: e.target.checked ? false : prev.isManager, isSMT: e.target.checked ? false : prev.isSMT }))}
                    />
                    <div className="w-11 h-6 bg-white peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-[#6b7280] peer-checked:after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#9F1239] border-[1.5px] border-[#FECDD3]"></div>
                  </label>
                  <div>
                    <div className="text-[13px] font-[800] text-[#9F1239] flex items-center gap-[6px]">
                      <ShieldCheck className="w-[14px] h-[14px] text-[#E11D48]" /> Designate as Executive Member
                    </div>
                    <div className="text-[11px] text-[#E11D48] leading-snug mt-[2px]">
                      If enabled, this employee will be granted Executive access with oversight privileges. Executives do not require a Line Manager.
                    </div>
                  </div>
                </div>
              </div>

              {/* SMT Toggle */}
              <div className="p-[16px] bg-[#F3E8FF] border border-[#D8B4FE] rounded-[10px]">
                <div className="flex items-center gap-[12px]">
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      checked={formData.isSMT}
                      onChange={(e) => setFormData(prev => ({ ...prev, isSMT: e.target.checked, isExecutive: e.target.checked ? false : prev.isExecutive, isManager: e.target.checked ? false : prev.isManager }))}
                    />
                    <div className="w-11 h-6 bg-white peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-[#6b7280] peer-checked:after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#6B21A8] border-[1.5px] border-[#D8B4FE]"></div>
                  </label>
                  <div>
                    <div className="text-[13px] font-[800] text-[#6B21A8] flex items-center gap-[6px]">
                      <ShieldCheck className="w-[14px] h-[14px] text-[#9333EA]" /> Designate as Senior Management Team (SMT)
                    </div>
                    <div className="text-[11px] text-[#9333EA] leading-snug mt-[2px]">
                      If enabled, this employee will be granted SMT access. SMTs do not require a Line Manager.
                    </div>
                  </div>
                </div>
              </div>

            </div>

            {formData.hire && (
              <div className="bg-[#D1FAE5] rounded-[8px] px-[12px] py-[10px] text-[12px] text-[#065F46] mb-[16px] border border-[#A7F3D0]">
                Pro-Rata = {prMonths} &divide; 12 = <strong className="font-[800]">{prFraction.toFixed(3)}</strong> ({prMonths} months)
              </div>
            )}

            <div className="flex gap-[10px] mt-[8px] flex-wrap">
              <button
                onClick={saveNewStaff} disabled={isSubmitting}
                className="px-[18px] py-[10px] bg-[#0D2B55] hover:bg-[#1a3d6e] text-white rounded-[8px] text-[13px] font-[800] inline-flex items-center gap-[8px] transition-colors shadow-sm disabled:opacity-50"
              >
                <CheckCircle className="w-[16px] h-[16px]" />
                {isSubmitting ? 'Saving...' : 'Save New Staff Member'}
              </button>
              <button
                onClick={clearForm} disabled={isSubmitting}
                className="px-[18px] py-[10px] bg-white border-[1.5px] border-[#E2DDD4] hover:border-[#0D2B55] text-[#0f1923] rounded-[8px] text-[13px] font-[700] inline-flex items-center gap-[8px] transition-colors"
              >
                <X className="w-[16px] h-[16px]" /> Clear Form
              </button>
            </div>
          </div>
        </div>

        {/* Sidebar Info Cards */}
        <div className="flex flex-col gap-[16px]">
          <div className="bg-white border border-[#E2DDD4] rounded-[14px] overflow-hidden shadow-sm">
            <div className="px-[18px] py-[14px] border-b border-[#E2DDD4] bg-[#FAF8F4] flex items-center gap-[10px]">
              <div className="w-[32px] h-[32px] rounded-[8px] bg-[#FFFBEB] text-[#D97706] shrink-0 flex items-center justify-center">
                <Calculator className="w-[16px] h-[16px]" />
              </div>
              <div className="text-[13px] font-[800] text-[#0D2B55]">Pro-Rata Formula</div>
            </div>
            <div className="p-[16px]">
              <div className="bg-[#0D2B55] rounded-[8px] p-[12px] font-mono text-[11px] text-[#e8c96a] leading-relaxed mb-[10px] shadow-inner">
                Before Year &rarr; 12 months<br />
                In Year &rarr; 13 &minus; hire month<br />
                After Year &rarr; 0 months<br />
                Pro-Rata = months &divide; 12
              </div>
              <div className="text-[11px] text-[#6b7280] leading-[1.6]">
                If hired before the current year, Pro-Rata = 1.000 (12 / 12 months). Mid-year joiners get (13 &minus; hire month) / 12.
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E2DDD4] rounded-[14px] overflow-hidden shadow-sm">
            <div className="px-[18px] py-[14px] border-b border-[#E2DDD4] bg-[#FAF8F4] flex items-center gap-[10px]">
              <div className="w-[32px] h-[32px] rounded-[8px] bg-[#D1FAE5] text-[#059669] shrink-0 flex items-center justify-center">
                <CheckCircle className="w-[16px] h-[16px]" />
              </div>
              <div className="text-[13px] font-[800] text-[#0D2B55]">What happens after saving?</div>
            </div>
            <div className="p-[16px]">
              <div className="flex flex-col gap-[10px]">
                <div className="flex gap-[10px] items-start text-[12px] text-[#0f1923]">
                  <span className="text-[#059669] font-[800] shrink-0">1.</span> Employee added to Staff Directory instantly.
                </div>
                <div className="flex gap-[10px] items-start text-[12px] text-[#0f1923]">
                  <span className="text-[#059669] font-[800] shrink-0">2.</span> Line manager can immediately initiate Q3 appraisal.
                </div>
                <div className="flex gap-[10px] items-start text-[12px] text-[#0f1923]">
                  <span className="text-[#059669] font-[800] shrink-0">3.</span> A temporary password ({defaultPassword}) is generated for the employee portal access.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Universal Custom Modal for System Alerts & Errors */}
      {modalConfig.isOpen && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-[16px] shadow-2xl w-full max-w-[420px] overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="flex justify-end p-[12px] bg-[#FAF8F4] border-b border-[#E2DDD4]">
              <button onClick={closeDialog} className="text-[#6b7280] hover:text-[#0D2B55] w-[24px] h-[24px] rounded-full bg-white border border-[#E2DDD4] flex items-center justify-center hover:bg-white/20 transition-colors">&times;</button>
            </div>
            <div className="p-[24px] text-center">
              <div className="flex justify-center mb-[16px]">
                {modalConfig.type === 'error' ? (
                  <div className="w-[54px] h-[54px] bg-red-100 rounded-full flex items-center justify-center text-red-600 shadow-sm">
                    <AlertTriangle className="w-[28px] h-[28px]" />
                  </div>
                ) : modalConfig.type === 'warning' ? (
                  <div className="w-[54px] h-[54px] bg-amber-100 rounded-full flex items-center justify-center text-amber-600 shadow-sm">
                    <AlertTriangle className="w-[28px] h-[28px]" />
                  </div>
                ) : (
                  <div className="w-[54px] h-[54px] bg-blue-100 rounded-full flex items-center justify-center text-blue-600 shadow-sm">
                    <Info className="w-[28px] h-[28px]" />
                  </div>
                )}
              </div>
              <h3 className="text-[18px] font-[800] text-slate-800 mb-[12px]">{modalConfig.title}</h3>
              <p className="text-[13px] text-slate-600 mb-[24px] whitespace-pre-wrap leading-relaxed px-[10px]">
                {modalConfig.message}
              </p>
              <button
                type="button"
                onClick={closeDialog}
                className={`w-full py-[12px] text-white font-[800] text-[13px] rounded-[10px] shadow-sm transition-colors ${modalConfig.type === 'error'
                  ? 'bg-red-600 hover:bg-red-700'
                  : modalConfig.type === 'warning'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-[#0D2B55] hover:bg-[#1a3d6e]'
                  }`}
              >
                Acknowledge
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success Modal */}
      {successModalOpen && (
        <div className="fixed inset-0 bg-[#0D2B55]/65 z-[100] flex items-center justify-center p-[20px] backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-[16px] w-full max-w-[440px] shadow-2xl overflow-hidden flex flex-col slide-in-from-bottom-4">
            <div className="bg-[#0D2B55] px-[22px] py-[16px] flex justify-between items-center shrink-0 text-white">
              <div className="text-[15px] font-[800]">Done</div>
              <button onClick={() => setSuccessModalOpen(false)} className="bg-white/10 w-[30px] h-[30px] rounded-[8px] flex items-center justify-center hover:bg-white/20 transition-colors">
                <X className="w-[20px] h-[20px]" />
              </button>
            </div>
            <div className="p-[28px] text-center">
              <div className="flex justify-center mb-[16px]">
                <div className="w-[64px] h-[64px] bg-[#D1FAE5] rounded-full flex items-center justify-center text-[#059669] shadow-sm">
                  <CheckCircle className="w-[32px] h-[32px]" />
                </div>
              </div>
              <div className="text-[16px] font-[800] text-[#0D2B55] mb-[8px]">New Staff Member Added</div>
              <div className="text-[13px] text-[#6b7280] leading-[1.6] mb-[24px] px-[10px]">{successDetail}</div>
              <button
                onClick={() => { setSuccessModalOpen(false); router.push('/dashboard/hr/staff'); }}
                className="w-full bg-[#0D2B55] hover:bg-[#1a3d6e] text-white py-[12px] rounded-[10px] text-[13px] font-[800] transition-colors shadow-sm"
              >
                Return to Directory
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
