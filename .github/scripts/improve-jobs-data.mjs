#!/usr/bin/env node
// Improve jobs.json data: normalize fields, add better tags, salary ranges, categories
// Run: node .github/scripts/improve-jobs-data.mjs

import { createHash } from 'node:crypto';

const fs = await import('node:fs');
const data = JSON.parse(fs.readFileSync('data/sections/jobs.json', 'utf8'));

const jobs = data.items;

// Arabic field value normalizers
const normalizeJobType = (type) => {
  if (!type) return '';
  const t = type.trim().toLowerCase();
  if (t.includes('full') || t.includes('دائم') || t.includes('مكثف')) return 'دائم';
  if (t.includes('part') || t.includes('مؤقت') || t.includes('بدوام')) return 'مؤقت';
  if (t.includes('remote') || t.includes('عن بعد') || t.includes('هجين')) return 'عن بعد';
  if (t.includes('stage') || t.includes('تدريب')) return 'تدريب';
  return type;
};

const normalizeExperience = (exp) => {
  if (!exp) return '';
  const e = exp.trim();
  const lower = e.toLowerCase();
  // Handle mixed Arabic/English patterns
  if (lower.includes('لا يشترط') || e.includes('لا يشترط')) return 'لا يشترط';
  // English patterns
  if (e.includes('1-3 years') || e.includes('1-3 سنة') || e.includes('1 to 3 years')) return '1-3 سنوات';
  if (e.includes('3-7 years') || e.includes('3-7 سنة') || e.includes('3 to 7 years')) return '3-7 سنوات';
  if (e.includes('1-2 years') || e.includes('1-2 سنة')) return '1-2 سنوات';
  if (e.includes('3-6 years') || e.includes('3-6 سنة')) return '3-6 سنوات';
  if (e.includes('5+ years') || e.includes('5 years') || e.includes('more than 5')) return '5 سنوات فأكثر';
  // Arabic patterns already in Arabic
  if (e.includes('1-3 سنوات') || e.includes('3-7 سنوات') || e.includes('1-2 سنوات')) return e;
  return exp;
};

const normalizeSalary = (salary) => {
  if (!salary) return { raw: '', numeric: null, range: null };
  const s = salary.trim();
  // Extract numeric value (remove EGP, space, etc)
  const numericMatch = s.match(/[\d,]+/);
  const numeric = numericMatch ? parseInt(numericMatch[0].replace(/,/g, ''), 10) : null;
  // Determine range label
  let range = '';
  if (numeric) {
    if (numeric < 5000) range = 'أقل من 5,000';
    else if (numeric < 10000) range = '5,000 - 10,000';
    else if (numeric < 20000) range = '10,000 - 20,000';
    else if (numeric < 50000) range = '20,000 - 50,000';
    else range = 'أكثر من 50,000';
  }
  // Check for "Negotiable"
  const isNegotiable = /^according|^Negotiable|^as discussed|^(حسب المقابلة)$/i.test(s);
  return { raw: s, numeric, range, isNegotiable };
};

const generateTags = (job) => {
  const tags = [];
  const fields = job.fields || {};
  
  // From experience
  if (fields['الخبرة']) {
    const exp = normalizeExperience(fields['الخبرة']);
    if (exp && !tags.includes(exp)) tags.push(exp);
  }
  
  // From job type
  if (fields['النوع']) {
    const jobType = normalizeJobType(fields['النوع']);
    if (jobType && !tags.includes(jobType)) tags.push(jobType);
  }
  
  // From salary range
  if (job.fields && job.fields['الراتب']) {
    const salaryInfo = normalizeSalary(job.fields['الراتب']);
    if (salaryInfo.range && !tags.includes(salaryInfo.range)) tags.push(salaryInfo.range);
  }
  
  // From field categories
  if (fields['المجال']) {
    const field = fields['المجال'].trim();
    if (field) {
      // Map common fields to tags
      const fieldTags = {
        'هندسة': 'هندسة',
        'إنتاج': 'إنتاج',
        'خدمة عملاء': 'خدمة عملاء',
        'مبيعات': 'مبيعات',
        'مكتب': 'مكتب',
        'إداري': 'إداري',
        'تقني': 'تقني',
      };
      const mapped = fieldTags[field] || field;
      if (!tags.includes(mapped)) tags.push(mapped);
    }
  }
  
  // From title keywords
  const title = (job.title || '').trim();
  const titleLower = title.toLowerCase();
  if (titleLower.includes('مدير') || titleLower.includes('manager')) tags.push('إدارة');
  if (titleLower.includes('مهندس') || titleLower.includes('engineer')) tags.push('هندسة');
  if (titleLower.includes('سكرتير') || titleLower.includes('secretary') || titleLower.includes('Receptionist')) tags.push('إدارة');
  if (titleLower.includes('مال') || titleLower.includes('finance') || titleLower.includes('محاسب')) tags.push('مال');
  if (titleLower.includes('باحث') || titleLower.includes('researcher')) tags.push('بحث');
  
  // Deduplicate while preserving order
  const seen = new Set();
  return tags.filter(t => !seen.has(t) && (seen.add(t), true));
};

// Improve each job
let improved = 0;
for (const job of jobs) {
  let changes = 0;
  
  // 1. Normalize experience
  if (job.fields && job.fields['الخبرة']) {
    const normalized = normalizeExperience(job.fields['الخبرة']);
    if (normalized && normalized !== job.fields['الخبرة']) {
      job.fields['الخبرة'] = normalized;
      changes++;
    }
  }
  
  // 2. Normalize job type
  if (job.fields && job.fields['النوع']) {
    const normalized = normalizeJobType(job.fields['النوع']);
    if (normalized && normalized !== job.fields['النوع']) {
      job.fields['النوع'] = normalized;
      changes++;
    }
  }
  
  // 3. Add salary range tag
  if (job.fields && job.fields['الراتب']) {
    const salaryInfo = normalizeSalary(job.fields['الراتب']);
    if (salaryInfo.range) {
      // Add as a tag if not already present
      const existingTags = job.tags || [];
      if (!existingTags.includes(salaryInfo.range)) {
        job.tags = (job.tags || []).concat(salaryInfo.range);
        changes++;
      }
    }
  }
  
  // 3. Generate and add comprehensive tags
  const newTags = generateTags(job);
  if (newTags && newTags.length > 0) {
    // Only add if significantly different
    const existingTagsSet = new Set(job.tags || []);
    const significantNew = newTags.filter(t => !existingTagsSet.has(t));
    if (significantNew.length > 0) {
      job.tags = [...(job.tags || []), ...significantNew];
      changes++;
    }
  }
  
  // 4. Clean up tags: remove English variants, deduplicate
  if (job.tags && job.tags.length > 0) {
    const cleaned = [];
    const seen = new Set();
    for (const tag of job.tags) {
      // Skip English experience variants if Arabic equivalent exists
      if (tag === '3-6 years' && job.tags.includes('3-6 سنوات')) continue;
      if (tag === '1-2 years' && job.tags.includes('1-2 سنوات')) continue;
      if (tag === '1-3 years' && job.tags.includes('1-3 سنوات')) continue;
      if (tag === '3-7 years' && job.tags.includes('3-7 سنوات')) continue;
      if (seen.has(tag)) continue;
      seen.add(tag);
      cleaned.push(tag);
    }
    if (cleaned.length !== job.tags.length) {
      job.tags = cleaned;
      changes++;
    }
  }
  
  // 4. Improve salary display format
  if (job.fields && job.fields['الراتب'] && job.fields['الراتب'].includes('EGP') === false && !job.fields['الراتب'].includes('ج') && !job.fields['الراتب'].includes('جنيه')) {
    // Add EGP if not present and it's a numeric salary
    const salary = job.fields['الراتب'];
    const numericMatch = salary.match(/[\d,]+/);
    if (numericMatch) {
      job.fields['الراتب'] = salary + ' EGP';
      changes++;
    }
  }
  
  // 5. Ensure subtitle is formatted properly
  if (job.subtitle) {
    // Ensure subtitle has "Company — Location" format
    if (!job.subtitle.includes('—')) {
      // Try to extract from fields
      const fields = job.fields || {};
      const company = fields['الجهة'] || '';
      const location = fields['الموقع'] || '';
      if (company && location) {
        job.subtitle = company + ' — ' + location;
        changes++;
      }
    }
  }
  
  if (changes > 0) improved++;
}

console.log('Jobs improved:', improved, 'of', jobs.length);

// Recalculate schemaVersion if any changes
if (improved > 0) {
  data.schemaVersion = 2;
  data.updatedAt = new Date().toISOString();
  fs.writeFileSync('data/sections/jobs.json', JSON.stringify(data, null, 2) + '\n');
  console.log('✓ data/sections/jobs.json updated (schemaVersion: 2)');
} else {
  console.log('No improvements needed');
}

// Show summary
if (improved > 0) {
  console.log('\nSample improvements:');
  for (const job of jobs.slice(0, 3)) {
    console.log('\n- ' + job.title);
    console.log('  tags:', (job.tags || []).join(', '));
    console.log('  experience:', job.fields?.[ 'الخبرة' ]);
    console.log('  job type:', job.fields?.[ 'النوع' ]);
    console.log('  salary:', job.fields?.[ 'الراتب' ]);
  }
}
