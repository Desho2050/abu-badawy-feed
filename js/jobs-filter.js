/* فلترة وتزيين قسم "فرص العمل" (Jobs Filter & Polish).
   يضيف شريط فلترة احترافي فوق القسم ويعزز عرض البطاقات. */

(function () {
  'use strict';

  /* ── enhanced filter function ── */
  function filterJobItemsEnhanced(filter) {
    var items = document.querySelectorAll('#section-jobs .ab-item');
    items.forEach(function (item) {
      var location = item.getAttribute('data-ab-f-الموقع') || '';
      var salaryText = item.getAttribute('data-ab-f-الراتب') || '';
      var experience = item.getAttribute('data-ab-f-الخبرة') || '';

      var show = true;

      // Location filter (case-insensitive partial match)
      if (filter.location && !location.includes(filter.location) && !location.toLowerCase().includes(filter.location.toLowerCase())) {
        show = false;
      }

      // Salary filter
      if (show && (filter.minSalary !== '' || filter.maxSalary !== '')) {
        var salaryNum = salaryText.replace(/[^\d]/g, '');
        if (salaryNum) {
          var salaryVal = Number(salaryNum);
          if (filter.minSalary !== '' && salaryVal < Number(filter.minSalary)) show = false;
          if (filter.maxSalary !== '' && salaryVal > Number(filter.maxSalary)) show = false;
        } else {
          var isNegotiable = salaryText.toLowerCase().includes('negotiable') || salaryText.toLowerCase().includes('حسب المقابلة');
          if (!isNegotiable) show = false;
        }
      }

      // Experience filter
      if (show && filter.experience) {
        var expLower = experience.toLowerCase();
        if (!expLower.includes(filter.experience.toLowerCase())) show = false;
      }

      if (show) {
        item.style.display = '';
        item.style.opacity = 1;
      } else {
        item.style.display = 'none';
        item.style.opacity = 0;
      }
    });
  }

  /* ── enhanced init filter bar ── */
  function initJobFilterBar() {
    var section = document.getElementById('section-jobs');
    if (!section || document.getElementById('job-filter-bar-enhanced')) return;

    var filter = window.jobFilterState || { location: '', minSalary: '', maxSalary: '', experience: '' };
    var filterBar = document.createElement('div');
    filterBar.id = 'job-filter-bar-enhanced';
    filterBar.className = 'job-filter-bar';

    // Location
    var locLabel = document.createElement('span');
    locLabel.className = 'form-label';
    locLabel.dir = 'rtl';
    locLabel.textContent = 'الموقع:';
    filterBar.appendChild(locLabel);
    var locInput = document.createElement('input');
    locInput.type = 'text';
    locInput.dir = 'ltr';
    locInput.placeholder = 'فلتر بالموقع...';
    locInput.value = filter.location;
    locInput.oninput = function () {
      filter.location = this.value;
      filterJobItemsEnhanced(filter);
    };
    filterBar.appendChild(locInput);

    // Min salary
    var minLabel = document.createElement('span');
    minLabel.className = 'form-label';
    minLabel.dir = 'rtl';
    minLabel.textContent = 'الراتب الأدنى:';
    filterBar.appendChild(minLabel);
    var minInput = document.createElement('input');
    minInput.type = 'number';
    minInput.dir = 'ltr';
    minInput.placeholder = '٠';
    minInput.value = filter.minSalary;
    minInput.oninput = function () {
      filter.minSalary = this.value;
      filterJobItemsEnhanced(filter);
    };
    filterBar.appendChild(minInput);

    // Max salary
    var maxLabel = document.createElement('span');
    maxLabel.className = 'form-label';
    maxLabel.dir = 'rtl';
    maxLabel.textContent = 'الراتب الأقصى:';
    filterBar.appendChild(maxLabel);
    var maxInput = document.createElement('input');
    maxInput.type = 'number';
    maxInput.dir = 'ltr';
    maxInput.placeholder = '٩٩٩٩٩';
    maxInput.value = filter.maxSalary;
    maxInput.oninput = function () {
      filter.maxSalary = this.value;
      filterJobItemsEnhanced(filter);
    };
    filterBar.appendChild(maxInput);

    // Experience
    var expLabel = document.createElement('span');
    expLabel.className = 'form-label';
    expLabel.dir = 'rtl';
    expLabel.textContent = 'الخبرة:';
    filterBar.appendChild(expLabel);
    var expSelect = document.createElement('select');
    expSelect.dir = 'ltr';
    expSelect.onchange = function () {
      filter.experience = this.value;
      filterJobItemsEnhanced(filter);
    };
    var expOptions = [
      ['', 'كل التجارب'],
      ['لا يشترط', 'لا يشترط'],
      ['1-3 سنوات', '1-3 سنوات'],
      ['3-7 سنوات', '3-7 سنوات'],
      ['7 سنوات فاكثر', '7 سنوات فأكثر']
    ];
    expOptions.forEach(function (opt) {
      var option = document.createElement('option');
      option.value = opt[0];
      option.text = opt[1];
      if (filter.experience === opt[0]) option.selected = true;
      expSelect.appendChild(option);
    });
    filterBar.appendChild(expSelect);

    // Clear filters button
    var clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'btn ghost small';
    clearBtn.dir = 'rtl';
    clearBtn.textContent = 'مسح الفلاتر';
    clearBtn.onclick = function () {
      locInput.value = '';
      minInput.value = '';
      maxInput.value = '';
      expSelect.selectedIndex = 0;
      window.jobFilterState = { location: '', minSalary: '', maxSalary: '', experience: '' };
      filterJobItemsEnhanced({ location: '', minSalary: '', maxSalary: '', experience: '' });
    };
    filterBar.appendChild(clearBtn);

    // Insert filter bar before the section title
    var title = section.querySelector('.ab-section-title');
    if (title) {
      section.insertBefore(filterBar, title);
    } else {
      section.insertBefore(filterBar, section.firstChild);
    }
  }

  /* ── run on DOM ready ── */
  function tryInitJobFilter() {
    var section = document.getElementById('section-jobs');
    var items = section ? section.querySelectorAll('.ab-item') : [];
    if (section && items.length > 0 && !document.getElementById('job-filter-bar-enhanced')) {
      initJobFilterBar();
      filterJobItemsEnhanced(window.jobFilterState || { location: '', minSalary: '', maxSalary: '', experience: '' });
    } else {
      setTimeout(tryInitJobFilter, 300);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', tryInitJobFilter);
  } else {
    setTimeout(tryInitJobFilter, 500);
  }
})();