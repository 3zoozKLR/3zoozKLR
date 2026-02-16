// --- GLOBAL CONFIG & DEMO DATA ---
const TESTMODE = true; // Set to false for live mode
let modalMode = 'edit'; // 'edit' or 'view'
let currentOfficerAvatar = null;
let currentOfficerCid = null;


window.selectedWarrantCitizen = null;

window.selectCitizenForWarrant = function (cid, fullname, photo) {
    closeWarrantSearchModal();

    window.selectedWarrantCitizen = { cid, fullname, photo };

    // ask Lua/server for totals + next warrant number + job
    fetch("https://my-mdt/getWarrantTotals", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({ citizenid: cid })
    }).catch(err => console.error("getWarrantTotals error", err));
};


let selectedCriminals = [];
let selectedCharges = [];
let currentCriminal = null;


// GLOBAL DOM REFS
const editCriminalModal = document.getElementById('edit-criminal-modal');
const criminalNameModal = document.getElementById('criminal-name-modal');

const statusSelect = document.getElementById('status-select');
const chargesListContainer = document.getElementById('charges-list');
const selectedChargesContainer = document.getElementById('charges-selected-container');
const chargeSearchInput = document.getElementById('charge-search');
const fineInput = document.getElementById('fine-input');
const jailInput = document.getElementById('jail-input');
const fineRecommended = document.getElementById('fine-recommended');
const jailRecommended = document.getElementById('jail-recommended');
const fineDiscountInput = document.getElementById('fine-discount-percentage');
const jailDiscountInput = document.getElementById('jail-discount-percentage');
const applyFineDiscountBtn = document.getElementById('apply-fine-discount');
const applyJailDiscountBtn = document.getElementById('apply-jail-discount');




// ----- Render Search Results -----
const citizenDetailsPanel = document.getElementById('citizen-details-panel');
// ----- Show Details (NEW FULL-SCREEN LAYOUT) -----
window.showCitizenDetails = function (idx) {
  const civ = window.lastCitizenSearchResults[idx];
  if (!civ) return;

  const charinfo    = civ.charinfo    || {};
  const metadata    = civ.metadata    || {};
  const money       = civ.money       || {};
  const job         = civ.job         || {};
  const company     = civ.company     || {};
  const mdt_details = civ.mdt_details || {};

  const fullname   = `${charinfo.firstname || ''} ${charinfo.lastname || ''}`.trim() || 'Unknown';
  const photo_url  = mdt_details.photo_url && mdt_details.photo_url.length > 2
    ? mdt_details.photo_url
    : 'FN_logo_bk.png';
  const gender     = charinfo.gender === 0 ? 'Male' : charinfo.gender === 1 ? 'Female' : 'N/A';

  // Compute real case count from RealCaseList
  let realCaseCount = 0;
  if (window.RealCaseList && Array.isArray(window.RealCaseList)) {
    realCaseCount = window.RealCaseList.filter(c =>
      Array.isArray(c.criminals) &&
      c.criminals.some(cr => String(cr.cid) === String(civ.citizenid))
    ).length;
  }
  const case_count = realCaseCount > 0 ? realCaseCount : (mdt_details.case_count || 0);

  // Format birthdate
  let birthdate = charinfo.birthdate || 'N/A';
  if (birthdate && birthdate.length === 10) {
    const [yyyy, mm, dd] = birthdate.split('-');
    birthdate = `${dd}/${mm}/${yyyy}`;
  }

  // Switch to citizen view page
  showPage('citizen-view');

  // Fill summary area
  const imgEl      = document.getElementById('cv-photo');
  const nameEl     = document.getElementById('cv-fullname');
  const jobEl      = document.getElementById('cv-job');
  const statusTag  = document.getElementById('cv-status-tag');
  const caseStat   = document.getElementById('cv-case-count');
  const jailStat   = document.getElementById('cv-jail-total');
  const fineStat   = document.getElementById('cv-fine-total');
  const bankStat   = document.getElementById('cv-bank');

  if (imgEl) imgEl.src = photo_url;
  if (nameEl) nameEl.textContent = fullname;
  if (jobEl) {
    jobEl.textContent = job.name
      ? `${job.name}${job.grade ? ` (${job.grade})` : ''}`
      : 'Unemployed';
  }
  if (statusTag) statusTag.textContent = `Status: ${civ.status || 'Unknown'}`;
  if (caseStat) caseStat.textContent   = case_count;
  if (bankStat) bankStat.textContent   = money.bank ?? 0;

  // If you track total jail/fine per citizen, set them here, else 0 for now
  if (jailStat) jailStat.textContent = civ.total_jail || 0;
  if (fineStat) fineStat.textContent = civ.total_fine ? `$${civ.total_fine}` : '$0';

  // Identity section
  const infoFullname = document.getElementById('cv-info-fullname');
  const infoCid      = document.getElementById('cv-info-cid');
  const infoGender   = document.getElementById('cv-info-gender');
  const infoBirth    = document.getElementById('cv-info-birthdate');
  const infoFp       = document.getElementById('cv-info-fingerprint');

  if (infoFullname) infoFullname.textContent = fullname;
  if (infoCid)      infoCid.textContent      = civ.citizenid;
  if (infoGender)   infoGender.textContent   = gender;
  if (infoBirth)    infoBirth.textContent    = birthdate;
  if (infoFp)       infoFp.textContent       = metadata.fingerprint || charinfo.fingerprint || '---';

  // Employment section
  const companyText = (company.label === 'N/A' || !company.label)
    ? 'N/A'
    : `${company.label} (${company.grade})`;

  const infoJob     = document.getElementById('cv-info-job');
  const infoCompany = document.getElementById('cv-info-company');
  const infoBank    = document.getElementById('cv-info-bank');

  if (infoJob) infoJob.textContent = job.name
    ? `${job.name}${job.grade ? ` (${job.grade})` : ''}`
    : 'N/A';
  if (infoCompany) infoCompany.textContent = companyText;
  if (infoBank)    infoBank.textContent    = money.bank ?? 'N/A';

  // Recent cases table
  const casesTbody = document.querySelector('#cv-recent-cases-table tbody');
  if (casesTbody) {
    casesTbody.innerHTML = '';
    if (window.RealCaseList && Array.isArray(window.RealCaseList)) {
      const related = window.RealCaseList.filter(c =>
        Array.isArray(c.criminals) &&
        c.criminals.some(cr => String(cr.cid) === String(civ.citizenid))
      ).slice(0, 5); // recent 5

      if (related.length === 0) {
        casesTbody.innerHTML =
          '<tr><td colspan="5" style="text-align:center;">No cases found</td></tr>';
      } else {
        related.forEach(c => {
          const tr = document.createElement('tr');
          tr.innerHTML = `
            <td>${c.id || c.caseid || '-'}</td>
            <td>${c.officerName || '-'}</td>
            <td>${c.status || '-'}</td>
            <td>${c.name || '-'}</td>
            <td>${c.startedAt || '-'}</td>
          `;
          casesTbody.appendChild(tr);
        });
      }
    }
  }

  // Gallery table (placeholder)
  const galleryTbody = document.querySelector('#cv-gallery-table tbody');
  if (galleryTbody) {
    galleryTbody.innerHTML =
      '<tr><td colspan="2" style="text-align:center;">No pictures yet</td></tr>';
  }
};




window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || !data.type) return;

    switch (data.type) {
      case 'setOfficerCid': {
        const cid = data.payload && data.payload.cid;
        if (cid) {
            currentOfficerCid = cid;
    
            const cidInput = document.getElementById('cid');
            const cidGroup = cidInput?.closest('.form-group');
    
            if (cidInput) {
                cidInput.value = cid;
                cidInput.readOnly = true;
            }
            if (cidGroup) {
                cidGroup.style.display = 'none'; // hide the field
            }
        }
        break;
        
    }
    
          

        // keep your other message types...
    }
});




// Open officer profile when clicking on the user profile
document.addEventListener('DOMContentLoaded', () => {
  const userProfiles = document.querySelectorAll('.user-profile');
  const overlay = document.getElementById('officer-profile-overlay');
  const modal = document.getElementById('officer-profile-modal');
  const closeBtn = document.getElementById('close-profile-modal-btn');
  const form = document.getElementById('officer-profile-form');

  

  userProfiles.forEach(profile => {
      profile.addEventListener('click', () => {
          
          overlay.classList.remove('hidden');
          modal.classList.remove('hidden');
      });
  });

  if (closeBtn) {
      closeBtn.addEventListener('click', () => {
          overlay.classList.add('hidden');
          modal.classList.add('hidden');
      });
  }

  if (overlay) {
      overlay.addEventListener('click', (e) => {
          if (e.target === overlay) {
              overlay.classList.add('hidden');
              modal.classList.add('hidden');
          }
      });
  }

  if (form) {
    form.addEventListener('submit', e => {
      e.preventDefault();
  
      const cid = currentOfficerCid || '';
      const avatarUrl = document.getElementById('avatar')?.value || '';
      const description = document.getElementById('description')?.value || '';
  
      fetch('https://my-mdt/saveOfficerProfile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=UTF-8' },
          body: JSON.stringify({
              cid: cid,
              avatar: avatarUrl,
              description: description
          })
      }).catch(err => console.error('NUI saveOfficerProfile error', err));
  
      overlay.classList.add('hidden');
      modal.classList.add('hidden');
  });
  
  
  }
});




const demoCitizens = [
    {
        citizenid: "CJX31241",
        charinfo: { firstname: "John", lastname: "Doe", gender: 0, birthdate: "1991-05-21", fingerprint: "FP-JOHN-123" },
        metadata: { fingerprint: "FP-JOHN-123", cid: "CJX31241" },
        money: { bank: 2500 },
        job: { name: "Police", grade: "Officer" },
        company: { label: "N/A", grade: "N/A" },
        mdt_details: { photo_url: "https://pbs.twimg.com/profile_images/1940344470290989057/1OUP8RgK_400x400.jpg", case_count: 2 }
    },
    {
        citizenid: "QWE78231",
        charinfo: { firstname: "Jane", lastname: "Smith", gender: 1, birthdate: "1988-10-11", fingerprint: "FP-JANE-456" },
        metadata: { fingerprint: "FP-JANE-456", cid: "QWE78231" },
        money: { bank: 5000 },
        job: { name: "Medic", grade: "Senior" },
        company: { label: "N/A", grade: "N/A" },
        mdt_details: { photo_url: "", case_count: 0 }
    },
    {
        citizenid: "OKL94412",
        charinfo: { firstname: "Ali", lastname: "Hassan", gender: 0, birthdate: "2000-01-01", fingerprint: "FP-ALI-789" },
        metadata: { fingerprint: "FP-ALI-789", cid: "OKL94412" },
        money: { bank: 1800 },
        job: { name: "Mechanic", grade: "Specialist" },
        company: { label: "AutoBahn", grade: "Lead" },
        mdt_details: { photo_url: "", case_count: 1 }
    }
];

const demoCases = [
  {
    id: "CASE-1001",
    name: "Armed Robbery at Legion Bank",
    status: "Open",
    officerName: "Officer John Doe",
    startedAt: "2025-01-15 14:32",
    criminals: [
      { cid: "CJX31241", name: "John Doe" }
    ]
  },
  {
    id: "CASE-1002",
    name: "Traffic Violation – High Speed",
    status: "Closed",
    officerName: "Officer Jane Smith",
    startedAt: "2025-02-03 09:10",
    criminals: [
      { cid: "QWE78231", name: "Jane Smith" }
    ]
  },
  {
    id: "CASE-1003",
    name: "Store Robbery at Grove Street",
    status: "Pending",
    officerName: "Officer Ali Hassan",
    startedAt: "2025-03-21 22:47",
    criminals: [
      { cid: "OKL94412", name: "Ali Hassan" }
    ]
  }
];


function closeWarrantSearchModal() {
    const modal = document.getElementById('warrant-search-modal');
    const input = document.getElementById('warrant-search-input');
    const results = document.getElementById('warrant-search-results');

    if (modal) modal.classList.add('hidden');
    if (input) input.value = '';
    if (results) {
        results.innerHTML = "<p class='empty-state'>Run a search...</p>";
    }
}


// --- GLOBAL STATE & FUNCTIONS for CITIZEN SEARCH ---
window.lastCitizenSearchResults = [];

// ----- Render Search Results -----
function renderCitizenResults(results) {
  const citizenSearchResults = document.getElementById('citizen-search-results');
  if (!citizenSearchResults) {
    console.warn('[MDT] renderCitizenResults: citizenSearchResults not found');
    return;
  }

  window.lastCitizenSearchResults = results || [];
  citizenSearchResults.innerHTML = '';

  if (!results || results.length === 0) {
    citizenSearchResults.innerHTML =
      '<p class="empty-state">No citizens found matching your search.</p>';
    return;
  }

  // Optional heading (text only, no idx here)
  citizenSearchResults.insertAdjacentHTML(
    'beforeend',
    `
    <div style="margin:4px 0 8px; padding:4px 2px; font-weight:700; font-size:0.95rem;">
      Citizen
    </div>
    `
  );

  results.forEach((civ, idx) => {
    const charinfo    = civ.charinfo    || {};
    const mdt_details = civ.mdt_details || {};

    const photo_url =
      mdt_details.photo_url && mdt_details.photo_url.length > 2
        ? mdt_details.photo_url
        : 'FN_logo_bk.png';

    const fullname = `${charinfo.firstname || ''} ${charinfo.lastname || ''}`.trim() || 'Unknown';
    const cid      = civ.citizenid || 'N/A';
    let birth      = charinfo.birthdate || 'N/A';
    if (birth.length === 10) {
      const [yyyy, mm, dd] = birth.split('-');
      birth = `${dd}/${mm}/${yyyy}`;
    }

citizenSearchResults.insertAdjacentHTML('beforeend', `
  <div id="citizen-search-result-${idx}"
       class="citizen-result-card"
       onclick="closeCitizenSearchModal(); showCitizenDetails(${idx});">

        <div class="citizen-result-inner">
          <div class="citizen-result-avatar-wrap">
            <img src="${photo_url}"
                 class="citizen-result-avatar"
                 alt="Citizen Photo"
                 onerror="this.src='FN_logo_bk.png'">
          </div>
          <div class="citizen-result-text">
            <div class="citizen-result-name">Citizen: ${fullname}</div>
            <div class="citizen-result-cid">${cid}</div>
          </div>
        </div>
      </div>
      `
    );
  });
}



// ----- Back to search -----
function returnToResults() {
    // (This function was also global via `window`, defining it here is better practice)
    const citizenSearchForm = document.getElementById('citizen-search-form');
    const citizenSearchResults = document.getElementById('citizen-search-results');
    const citizenDetailsPanel = document.getElementById('citizen-details-panel');

    if (citizenSearchForm) citizenSearchForm.style.display = '';
    if (citizenSearchResults) citizenSearchResults.style.display = '';
    if (citizenDetailsPanel) {
        citizenDetailsPanel.style.display = 'none';
        citizenDetailsPanel.innerHTML = '';
    }
}
window.returnToResults = returnToResults; // Keep it attached to window for the onclick handlers


// --- EVENT LISTENERS & INITIALIZATION ---
document.addEventListener('DOMContentLoaded', function() {
        async function fetchPlayerFromDatabase(query) {
            // Use the correct NUI scheme for communication with client.lua
            fetch(`https://my-mdt/searchPlayers`, { // Not searchCitizens!
                method: 'POST',
                headers: { 'Content-Type': 'application/json; charset=UTF-8' },
                body: JSON.stringify({ query }),
            });

            // Note: NUI callbacks are fire-and-forget. The response is handled by the window.addEventListener('message') below.
        }

        
        // Close MDT when clicking outside the main content
        document.addEventListener('mousedown', function(event) {
            const uiWrapper = document.getElementById('ui-wrapper');
            const mdtContainer = document.querySelector('.app-container'); // The main content container

            // Check if the click is on the wrapper (the empty background) and not on the container itself
            if (uiWrapper && mdtContainer && event.target === uiWrapper) {
                // Send NUI callback to client.lua to close the MDT
                fetch(`https://my-mdt/closeMdt`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json; charset=UTF-8' },
                    body: JSON.stringify({}),
                });
            }
        });




        async function fetchCitizenFromDatabase(query) {
    fetch(`https://my-mdt/searchCitizens`, { // Assuming a different endpoint for citizen search
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify({ query } ),
    });
}



function closeWarrantSearchModal() {
    const modal = document.getElementById('warrant-search-modal');
    const input = document.getElementById('warrant-search-input');
    const results = document.getElementById('warrant-search-results');

    if (modal) modal.classList.add('hidden');
    if (input) input.value = '';
    if (results) results.innerHTML = "<p class='empty-state'>Run a search...</p>";
}


function handleWarrantSearch() {
    const input = document.getElementById('warrant-search-input');
    const list = document.getElementById('warrant-search-results');
    if (!input || !list) return;

    const query = input.value.trim();
    if (!query) {
        list.innerHTML = "<p class='empty-state'>Please enter a name or CID to search.</p>";
        return;
    }

    list.innerHTML = "<p class='empty-state'>Searching...</p>";

    // same endpoint you use in handleCitizenSearch
    fetch("https://my-mdt/searchCitizens", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=UTF-8" },
        body: JSON.stringify(query),
    }).catch(err => {
        console.error("warrant search error", err);
        list.innerHTML = "<p class='empty-state'>Error while searching in database.</p>";
    });
}



let isMdtOpen = true;

//const uiWrapper = document.getElementById('ui-wrapper');
//uiWrapper.classList.add('hidden');


let currentOfficerAvatar = null;
window.addEventListener('message', function (event) {
    const data = event.data;
    if (!data || !data.type) return;

    switch (data.type) {
        case 'setVisible': {
            if (data.payload === true) {
                uiWrapper.classList.remove('hidden');
                isMdtOpen = true;
            } else {
                uiWrapper.classList.add('hidden');
                isMdtOpen = false;
            }
            break;
        }

        case 'setPlayerName': {
            const nameEl = document.querySelector('.user-profile-name');
            if (nameEl) nameEl.textContent = data.name;
            break;
        }

        case 'updateDashboard': {
            const stats = data.payload;
            if (stats) {
                const dashboardPage = document.getElementById('dashboard-page');
                if (dashboardPage) {
                    dashboardPage.querySelector('.stat-card:nth-child(1) h2').textContent = stats.cases || 0;
                    dashboardPage.querySelector('.stat-card:nth-child(2) h2').textContent = stats.reports || 0;
                    dashboardPage.querySelector('.stat-card:nth-child(3) h2').textContent = stats.police || 0;
                    dashboardPage.querySelector('.stat-card:nth-child(4) h2').textContent = stats.criminals || 0;
                }
            }
            break;
        }

        case 'showSearchResults': {
            const searchResultsContainer = document.getElementById('criminal-search-results');
            if (!searchResultsContainer) break;

            searchResultsContainer.innerHTML = '';

            const results = data.payload;
            if (results && results.length > 0) {
                results.forEach(player => {
                    let fullname = '';
                    const charinfo = player.charinfo || {};

                    if (charinfo.firstname && charinfo.lastname) {
                        fullname = `${charinfo.firstname} ${charinfo.lastname}`.trim();
                    } else if (player.name) {
                        fullname = player.name;
                    } else {
                        fullname = 'Unknown Civilian';
                    }

                    const cid = (player.metadata && player.metadata.cid) ? player.metadata.cid : 'N/A';
                    const gender = (charinfo.gender === 0) ? 'Male' : 'Female';

                    const criminalDataString = JSON.stringify(player).replace(/"/g, '&quot;');

                    const popupHtml = `
                        <div class="criminal-popup-simple">
                            <div class="criminal-info">
                                <div class="criminal-avatar">MT</div>
                                <div class="criminal-name-cid">
                                    <div class="criminal-name">${fullname}</div>
                                    <div class="criminal-cid">${cid}</div>
                                </div>
                            </div>
                            <button class="btn btn-primary btn-sm select-player-btn" data-criminal="${criminalDataString}">Select</button>
                        </div>
                    `;
                    searchResultsContainer.insertAdjacentHTML('beforeend', popupHtml);

                    const lastItem = searchResultsContainer.lastElementChild;
                    lastItem.addEventListener('click', function () {
                        fetch('https://my-mdt/getCivilianDetails', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json; charset=UTF-8' },
                            body: JSON.stringify({ citizenid: player.citizenid }),
                        }).catch(err => console.error('Error sending civilian detail request:', err));
                    });
                });
            } else {
                searchResultsContainer.innerHTML = '<p class="empty-state">no civilian found</p>';
            }
            break;
        }

        case 'setOfficerProfile': {
            const avatarUrl = data.payload && data.payload.avatar || '';

            currentOfficerAvatar = avatarUrl && avatarUrl.trim().length > 0
                ? avatarUrl.trim()
                : 'FN_logo_bk.png';

            document.querySelectorAll('.user-avatar').forEach(el => {
                el.innerHTML = '';
                const img = document.createElement('img');
                img.src = currentOfficerAvatar;
                img.alt = 'Officer Avatar';
                img.className = 'user-avatar-img';
                img.onerror = function () {
                    this.src = 'FN_logo_bk.png';
                };
                el.appendChild(img);
            });
            break;
        }

        case 'setOfficersList': {
            const officers = data.payload || [];
            const tbody = document.querySelector('.officers-table tbody');
            if (!tbody) break;

            tbody.innerHTML = '';

            if (officers.length === 0) {
                tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:20px;">No officers found</td></tr>';
                break;
            }

            officers.forEach(off => {
                const avatar = off.avatar_image || 'FN_logo_bk.png';
                const createdAt = off.last_activity_at || '-';
                const fullname = off.firstname && off.lastname
                    ? `${off.firstname} ${off.lastname}`
                    : off.name || 'Unknown';

                let roleLabel = off.job || '';
                if (window.Config && Config.Roles && Config.Roles[off.job]) {
                    roleLabel = Config.Roles[off.job];
                }

                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>
                        <div class="user-cell">
                            <div class="user-avatar-circle">
                                <img src="${avatar}" alt="" onerror="this.src='FN_logo_bk.png';">
                            </div>
                            <span class="officer-name">${fullname}</span>
                        </div>
                    </td>
                    <td>${roleLabel}</td>
                    <td>${off.cases_count || 0}</td>
                    <td>${off.reports_count || 0}</td>
                    <td>${createdAt}</td>
                    <td>
                        <button class="btn-actions">
                            Actions <i class="bx bx-chevron-down"></i>
                        </button>
                    </td>
                `;
                tbody.appendChild(tr);
            });
            break;
        }

        case 'showWarrantSearchResults': {
            const results = data.payload || [];
            const list = document.getElementById('warrant-search-results');
            if (!list) break;

            list.innerHTML = "";

            if (!results.length) {
                list.innerHTML = "<p class='empty-state'>No citizens found matching your search.</p>";
                break;
            }

            results.forEach((civ) => {
                const charinfo = civ.charinfo || {};
                const mdtdetails = civ.mdtdetails || {};
                const fullname = (charinfo.firstname + " " + charinfo.lastname).trim() || "Unknown";
                const cid = civ.citizenid || "NA";
                const photourl = mdtdetails.photourl && mdtdetails.photourl.length > 2
                    ? mdtdetails.photourl
                    : "FNlogobk.png";

                list.insertAdjacentHTML(
                    "beforeend",
                    `
                    <div class="citizen-result-card"
                         onclick="selectCitizenForWarrant('${cid}', '${fullname.replace(/'/g,"")}', '${photourl}')">
                      <div class="citizen-result-inner">
                        <div class="citizen-result-avatar-wrap">
                          <img src="${photourl}" class="citizen-result-avatar" alt="Citizen Photo"
                               onerror="this.src='FNlogobk.png';">
                        </div>
                        <div class="citizen-result-text">
                          <div class="citizen-result-name">${fullname}</div>
                          <div class="citizen-result-cid">${cid}</div>
                        </div>
                      </div>
                    </div>
                    `
                );
            });
            break;
        }
        case 'receiveWarrantTotals': {
    const { jail = 0, fine = 0, warrant_number = "#00001", job = "Unemployed" } = data.payload || {};
    const citizen = window.selectedWarrantCitizen;
    if (!citizen) break;

    const img = document.getElementById('warrant-citizen-photo');
    if (img) img.src = citizen.photo || 'FNlogobk.png';

    document.getElementById('warrant-citizen-name').textContent = citizen.fullname;
    document.getElementById('warrant-citizen-job').textContent = job;
    document.getElementById('warrant-jail').textContent = `${jail} Months`;
    document.getElementById('warrant-fine').textContent = `$${Number(fine || 0).toLocaleString()}`;
    document.getElementById('warrant-number').textContent = warrant_number;

    document.getElementById('create-warrant-modal').classList.remove('hidden');
    break;
}

    }
});

    function closeWarrantCreateModal() {
    document.getElementById('create-warrant-modal').classList.add('hidden');
}

function submitWarrant() {
    const citizen = window.selectedWarrantCitizen;
    if (!citizen) return;

    const reason = document.getElementById('warrant-reason').value.trim();
    const procedure = document.getElementById('warrant-procedure').value.trim();
    if (!reason || !procedure) return;

    fetch("https://my-mdt/createWarrant", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({
            citizenid: citizen.cid,
            reason,
            procedure
        })
    }).catch(err => console.error("createWarrant error", err));

    closeWarrantCreateModal();
}


        // --- Search input & button ---
        const executeSearchBtn = document.getElementById('execute-search-btn');
        const searchInput = document.getElementById('criminal-search-input');

        function handleCriminalSearch() {
            const query = searchInput.value.trim();
            const searchResultsContainer = document.getElementById('criminal-search-results');

            if (!query) {
                searchResultsContainer.innerHTML = '<p class="empty-state">Please enter a name or CID to search.</p>';
                return;
            }

            
            searchResultsContainer.innerHTML = '<p class="empty-state">Searching...</p>';

            // Call server to search in database via NUI callback
            fetchPlayerFromDatabase(query);
        }

        if (executeSearchBtn) {
            executeSearchBtn.addEventListener('click', handleCriminalSearch);
        }



        if (searchInput) {
            searchInput.addEventListener('keyup', function(event) {
                if (event.key === 'Enter') {
                    event.preventDefault();
                    handleCriminalSearch();
                }
            });
        }
        // --- Page navigation ---
        const navLinks = document.querySelectorAll('.nav-link');
const pages = document.querySelectorAll('.page');

function showPage(pageId) {
    if (!pageId) return;

    pages.forEach(p => p.classList.add('hidden'));
    const activePage = document.getElementById(pageId + '-page');
    if (activePage) {
        activePage.classList.remove('hidden');
    }

    if (pageId === 'officers') {
        fetch('https://my-mdt/getOfficersList', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=UTF-8' },
            body: JSON.stringify({})
        }).catch(err => console.error('MDT getOfficersList error', err));
    }

    navLinks.forEach(link => {
        link.parentElement.classList.remove('active');
        if (link.dataset.page === pageId) {
            link.parentElement.classList.add('active');
            const parentSubmenu = link.closest('.has-submenu');
            if (parentSubmenu) {
                parentSubmenu.classList.add('active');
            }
        }
    });
}

window.showPage = showPage;

// generic nav for all links EXCEPT warrants
navLinks.forEach(link => {
    link.addEventListener('click', function (e) {
        const pageId = this.dataset.page;

        if (pageId === 'warrants') {
            // special behavior, handled below
            return;
        }

        e.preventDefault();
        showPage(pageId);
    });
});

// special handler for Create A Warrant
const createWarrantLink = document.querySelector("a.nav-link[data-page='warrants']");
if (createWarrantLink) {
    createWarrantLink.addEventListener('click', function (e) {
        e.preventDefault(); // no page switch at all

        const modal = document.getElementById('warrant-search-modal');
        if (modal) {
            modal.classList.remove('hidden');
        }
    });
}

// initial page
showPage('dashboard');


        // --- Theme toggle ---
        const themeToggleBtns = document.querySelectorAll('.theme-toggle-btn');
        const htmlElement = document.documentElement;
        const applyTheme = (theme) => {
            htmlElement.classList.remove('dark-mode', 'light-mode');
            htmlElement.classList.add(theme);
            localStorage.setItem('theme', theme);
        };
        const currentTheme = localStorage.getItem('theme') || 'dark-mode';
        applyTheme(currentTheme);
        themeToggleBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const newTheme = htmlElement.classList.contains('dark-mode') ? 'light-mode' : 'dark-mode';
                applyTheme(newTheme);
            });
        });

        // --- Sidebar submenu toggle ---
        document.querySelectorAll('.has-submenu > a').forEach(menu => {
            menu.addEventListener('click', function(e) {
                e.preventDefault();
                this.parentElement.classList.toggle('active');
            });
        });

        // --- Modal handling ---
        const addCriminalBtn = document.querySelector('.add-criminal-btn');
        const addCriminalModal = document.getElementById('add-criminal-modal');
        const closeModalBtn = addCriminalModal.querySelector('.close-modal-btn');
        const discardBtn = addCriminalModal.querySelector('.discard-search-btn');

        if (addCriminalBtn) addCriminalBtn.addEventListener('click', () => addCriminalModal.classList.remove('hidden'));
        if (closeModalBtn) closeModalBtn.addEventListener('click', () => addCriminalModal.classList.add('hidden'));
        if (discardBtn) discardBtn.addEventListener('click', () => addCriminalModal.classList.add('hidden'));
        const saveCaseBtn = document.getElementById('save-case-btn');
        if (saveCaseBtn) {
            saveCaseBtn.addEventListener('click', createCase);
        }

        



        // --- Quill Editor ---
        if (document.getElementById('description-editor')) {
            var quill = new Quill('#description-editor', {
                theme: 'snow',
                modules: {
                    toolbar: [
                        [{ 'header': [1, 2, 3, false] }],
                        ['bold', 'italic', 'underline', 'strike'],
                        [{ 'list': 'ordered' }, { 'list': 'bullet' }],
                        [{ 'color': [] }, { 'background': [] }],
                        ['link', 'image'],
                        ['clean']
                    ]
                },
                placeholder: '',
            });
        }

        // --- Criminals Data Store ---
        let selectedCriminals = [];
        
        // --- Case Creation Logic ---
        
    function createCase() {
    const caseName = document.getElementById('case-name').value.trim();
    const caseType = document.getElementById('case-type').value;
    const caseDescription = quill.root.innerHTML; // Get HTML content from Quill
    
    if (!caseName) {
        return;
    }
    
    if (selectedCriminals.length === 0) {
        return;
    }
    
    // Get case-level discount percentages (if inputs exist in your UI)
    const fineDiscountPercentage = parseInt(document.getElementById('fine-discount-percentage')?.value || '0') || 0;
    const jailDiscountPercentage = parseInt(document.getElementById('jail-discount-percentage')?.value || '0') || 0;
    
    // 1. Gather all data with discount support
    const caseData = {
    name: caseName,
    type: caseType,
    description: caseDescription,
    fine_discount_percentage: fineDiscountPercentage,
    jail_discount_percentage: jailDiscountPercentage,
    criminals: selectedCriminals.map((criminal, index) => {
        const row = document.querySelector(
            `#create-case-page .data-table tbody tr[data-index="${index}"]`
        );

        const statusFromRow = row
            ? row.children[2].textContent.trim()
            : (criminal.status || 'Undefined');

        const fineFromRow = row
            ? (parseInt(row.children[3].textContent.trim()) || 0)
            : (criminal.total_fine ?? criminal.fine ?? 0);

        const jailFromRow = row
            ? (parseInt(row.children[4].textContent.trim()) || 0)
            : (criminal.total_jail ?? criminal.jail ?? 0);

        return {
            ...criminal,
            status: statusFromRow,
            fine: fineFromRow,
            jail: jailFromRow,
            charges: criminal.charges || []   // keep charges explicitly
        };
    }),
};

    
    // 2. Send to server via NUI
    fetch(`https://my-mdt/createCase`, {
        method: 'POST',
        headers: { 
            'Content-Type': 'application/json; charset=UTF-8' 
        },
        body: JSON.stringify(caseData),
    });
    
    // 3. Clear form and reset state
    document.getElementById('case-name').value = '';
    quill.setText('');
    selectedCriminals = [];
    renderCriminalsTable();
    
    // Reset discount inputs if they exist
    const fineDiscountInput = document.getElementById('fine-discount-percentage');
    const jailDiscountInput = document.getElementById('jail-discount-percentage');
    if (fineDiscountInput) fineDiscountInput.value = '';
    if (jailDiscountInput) jailDiscountInput.value = '';
}

    




        
        // --- NUI Message Listener Update ---
        // Add a new case to the switch statement to handle the server response
        window.addEventListener('message', function(event) {
            const data = event.data;
            
            switch (data.type) {
                // ... existing cases ...
                case 'caseCreated':
                    // Assuming server sends back the full case object
                    renderCaseView(data.payload);
                    // Update dashboard case count (assuming server sends the new count)
                    if (data.payload.newCaseCount !== undefined) {
                        const dashboardPage = document.getElementById('dashboard-page');
                        if (dashboardPage) {
                            dashboardPage.querySelector('.stat-card:nth-child(1) h2').textContent = data.payload.newCaseCount;
                        }
                    }
                    break;
            }
        });

        // Function to render the criminals in the Meta Options table
        function renderCriminalsTable() {
            const tableBody = document.querySelector('#create-case-page .data-table tbody');
            tableBody.innerHTML = ''; // Clear existing rows

            if (selectedCriminals.length === 0) {
                tableBody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding: 20px;">No data available in table</td></tr>';
                return;
            }

            selectedCriminals.forEach((criminal, index) => {
                const row = `
                    <tr data-index="${index}" data-identifier="${criminal.identifier}">
                        <td>${criminal.metadata?.cid || 'N/A'}</td>
                        <td>
                            <div style="display: flex; align-items: center;">
                                <div style="width: 30px; height: 30px; background: #333; border-radius: 5px; margin-right: 10px; display: flex; justify-content: center; align-items: center; color: white; font-weight: bold;">MT</div>
                                <div>
                                    <div>${criminal.charinfo?.firstname || ''} ${criminal.charinfo?.lastname || ''}</div>
                                    <small>${(criminal.job?.name === 'unemployed' ? 'Civilian' : criminal.job?.name) || 'Civilian'}</small>
                                </div>
                            </div>
                        </td>
                        <td>Undefined</td>
                        <td>0</td>
                        <td>0</td>
                        <td>
                            <a href="#" class="action-link edit-criminal-btn" data-index="${index}">Edit</a>
                            <a href="#" class="action-link delete-criminal-btn" data-index="${index}">Delete</a>
                        </td>
                    </tr>
                `;
                tableBody.insertAdjacentHTML('beforeend', row);
            });
        }



        // --- Player selection / Criminal Management ---
        document.addEventListener('click', function(e) {
            // 1. Handle 'Select' button click in the search modal
            if (e.target && e.target.classList.contains('select-player-btn')) {
                e.preventDefault();
                const index = e.target.dataset.index;
                const criminal = JSON.parse(e.target.dataset.criminal);

                // Add the criminal to the local store
                selectedCriminals.push(criminal);
                
                // Re-render the table
                renderCriminalsTable();

                // Close the modal
                const addCriminalModal = document.getElementById('add-criminal-modal');
                if (addCriminalModal) {
                    addCriminalModal.classList.add('hidden');
                }
                
                // Clear search results
                const searchResultsContainer = document.getElementById('criminal-search-results');
                searchResultsContainer.innerHTML = '<p class="empty-state">No data available in table</p>';
            }

            // 2. Handle 'Delete' button click in the Meta Options table
            if (e.target && e.target.classList.contains('delete-criminal-btn')) {
                e.preventDefault();
                const index = parseInt(e.target.dataset.index);
                
                // Remove the criminal from the local store
                selectedCriminals.splice(index, 1);

                // Re-render the table
                renderCriminalsTable();
            }

            // 3. Handle 'Edit' button click in the Meta Options table
            if (e.target && e.target.classList.contains('edit-criminal-btn')) {
                e.preventDefault();
                const index = parseInt(e.target.dataset.index);
                const criminal = selectedCriminals[index];
                if (criminal) {
                    openModal(criminal);
                }
            }
        });

        // --- Initial render of the table (empty) ---
        renderCriminalsTable();
    });



    // --- EDIT CRIMINAL MODAL LOGIC ---
    document.addEventListener('DOMContentLoaded', () => {
        const openEditModalBtn = document.getElementById('open-edit-modal'); // You'll need a button to open this for testing
        const closeEditModalBtn = document.getElementById('close-edit-modal-btn');
        const closeEditModalFooterBtn = document.getElementById('close-edit-modal-footer-btn');

        // --- Config Data (populated by NUI) ---
        let Config = { StatusOptions: [], Charges: {} };

        // --- NUI Message Listener ---
        window.addEventListener('message', function(event) {
            const data = event.data;

            switch (data.type) {
                case 'setVisible':
                    break;
                case 'updateDashboard':
                    // ... (existing logic)
                    break;
                case 'showSearchResults':
                    // ... (existing logic)
                    break;
                case 'loadConfig':
                    Config = data.payload;
                    populateStatusOptions();
                    renderChargeCards();
                    break;
                case 'openModal':
                    openModal(data.payload);
                    break;

            }
        });

        let selectedCharges = [];
        let currentCriminal = null;



// --- UI Elements ---




        // --- Functions ---

        function populateStatusOptions() {
            statusSelect.innerHTML = '';
            Config.StatusOptions.forEach(status => {
                const option = document.createElement('option');
                option.value = status;
                option.textContent = status;
                statusSelect.appendChild(option);
            });
        }

        function renderChargeCards(filter = '') {
            chargesListContainer.innerHTML = '';
            for (const categoryName in Config.Charges) {
                const category = Config.Charges[categoryName];
                const filteredCharges = Object.entries(category.charges).filter(([chargeName]) => 
                    chargeName.toLowerCase().includes(filter.toLowerCase())
                );

                if (filteredCharges.length > 0) {
                    const categoryDiv = document.createElement('div');
                    categoryDiv.className = 'charge-category';
                    categoryDiv.innerHTML = `<h3>${categoryName}</h3>`;

                    const cardsContainer = document.createElement('div');
                    cardsContainer.className = 'charge-cards-container';

                    filteredCharges.forEach(([chargeName, details]) => {
                        const card = document.createElement('div');
                        card.className = `charge-card ${category.color}`;
                        card.innerHTML = `
                            <div class="charge-card-name">${chargeName}</div>
                            <div class="charge-card-details">
                                <div class="charge-card-detail">
                                    <span class="charge-card-detail-value">${details.jail}</span>
                                    <span class="charge-card-detail-label">Months Jail</span>
                                </div>
                                <div class="charge-card-detail">
                                    <span class="charge-card-detail-value">${details.fine}</span>
                                    <span class="charge-card-detail-label">Fine</span>
                                </div>
                            </div>
                            <button class="btn-add">+ Add</button>
                        `;
                        card.querySelector('.btn-add').addEventListener('click', () => addCharge(chargeName, details, category.color));
                        cardsContainer.appendChild(card);
                    });

                    categoryDiv.appendChild(cardsContainer);
                    chargesListContainer.appendChild(categoryDiv);
                }
            }
        }

        function addCharge(chargeName, details, color) {
            if (!selectedCharges.some(c => c.name === chargeName)) {
                selectedCharges.push({ name: chargeName, ...details, color });
                renderSelectedCharges();
                updateTotals();
            }
        }

        function removeCharge(chargeName) {
            selectedCharges = selectedCharges.filter(c => c.name !== chargeName);
            renderSelectedCharges();
            updateTotals();
        }

        function renderSelectedCharges() {
            selectedChargesContainer.innerHTML = '';
            selectedCharges.forEach(charge => {
                const badge = document.createElement('div');
                badge.className = 'selected-charge-badge';
                badge.style.backgroundColor = charge.color;
                badge.textContent = charge.name;
                badge.addEventListener('click', () => removeCharge(charge.name));
                selectedChargesContainer.appendChild(badge);
            });
        }

        function updateTotals() {
            const totalJail = selectedCharges.reduce((sum, charge) => sum + charge.jail, 0);
            const totalFine = selectedCharges.reduce((sum, charge) => sum + charge.fine, 0);

            jailRecommended.textContent = totalJail;
            fineRecommended.textContent = totalFine;

            jailInput.value = totalJail;
            fineInput.value = totalFine;

            fineDiscountInput.value = '';
            jailDiscountInput.value = '';
        }

        function applyDiscount(type) {
            const baseJail = parseInt(jailRecommended.textContent);
            const baseFine = parseInt(fineRecommended.textContent);

            if (type === 'jail') {
                const discount = parseFloat(jailDiscountInput.value);
                if (!isNaN(discount) && discount >= 0 && discount <= 100) {
                    const discountedJail = Math.round(baseJail * (1 - discount / 100));
                    jailInput.value = discountedJail;
                } else {
                    jailInput.value = baseJail;
                }
            } else if (type === 'fine') {
                const discount = parseFloat(fineDiscountInput.value);
                if (!isNaN(discount) && discount >= 0 && discount <= 100) {
                    const discountedFine = Math.round(baseFine * (1 - discount / 100));
                    fineInput.value = discountedFine;
                } else {
                    fineInput.value = baseFine;
                }
            }
        }
        
    let modalMode = 'edit';

function openModal(criminal) {
    currentCriminal = criminal;
    modalMode = 'edit';
    const fineLabel = document.querySelector('label[for="fine-input"]');
    const jailLabel = document.querySelector('label[for="jail-input"]');
    if (fineLabel) fineLabel.textContent = 'Fine (Recommended: 0)';
    if (jailLabel) jailLabel.textContent = 'Jail (Recommended: 0)';

    statusSelect.disabled = false;
    fineInput.disabled = false;
    jailInput.disabled = false;
    fineDiscountInput.disabled = false;
    jailDiscountInput.disabled = false;
    applyFineDiscountBtn.disabled = false;
    applyJailDiscountBtn.disabled = false;
    document.getElementById('stash-evidence').disabled = false;
    document.getElementById('picture-of-criminal').disabled = false;
    const chargeSearchGroup = document.querySelector('.form-group #charge-search')?.parentElement;
    if (chargeSearchGroup) chargeSearchGroup.style.display = '';
    chargeSearchInput.disabled = false;
    const saveBtn = document.querySelector('.btn-save');
    if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.style.display = '';
    }

    criminalNameModal.textContent =
        `${criminal.charinfo?.firstname || ''} ${criminal.charinfo?.lastname || ''}`.trim();
    document.getElementById('stash-evidence').value = criminal.stash || 'Undefined';
    document.getElementById('picture-of-criminal').value = criminal.picture || 'nopp';
    statusSelect.value = criminal.status || 'Undefined';

    selectedCharges = Array.isArray(criminal.charges) ? criminal.charges.slice() : [];
    selectedChargesContainer.innerHTML = '';
    renderSelectedCharges();
    renderChargeCards();

    const baseFine = (criminal.baseFine != null)
        ? criminal.baseFine
        : selectedCharges.reduce((sum, c) => sum + (c.fine || 0), 0);

    const baseJail = (criminal.baseJail != null)
        ? criminal.baseJail
        : selectedCharges.reduce((sum, c) => sum + (c.jail || 0), 0);

    const discFine = (criminal.fine_discount_percentage != null)
        ? criminal.fine_discount_percentage
        : 0;

    const discJail = (criminal.jail_discount_percentage != null)
        ? criminal.jail_discount_percentage
        : 0;

    const afterFine = (criminal.total_fine != null)
        ? criminal.total_fine
        : Math.round(baseFine * (1 - discFine / 100));

    const afterJail = (criminal.total_jail != null)
        ? criminal.total_jail
        : Math.round(baseJail * (1 - discJail / 100));

    // Update labels and fields exactly as you described
    if (fineLabel) fineLabel.textContent = `Fine (${baseFine})`;   // Fine (500)
    if (jailLabel) jailLabel.textContent = `Jail (${baseJail})`;   // Jail (45)

    fineRecommended.textContent = baseFine;
    jailRecommended.textContent = baseJail;

    fineInput.value = afterFine;               // 250
    jailInput.value = afterJail;               // 23
    fineDiscountInput.value = discFine;        // 50
    jailDiscountInput.value = discJail;        // 50

    editCriminalModal.classList.remove('hidden');
}







    document.querySelector('.btn-save').addEventListener('click', () => {
    if (!currentCriminal || modalMode !== 'edit') return;

    const newFineAfter = parseInt(document.getElementById('fine-input').value) || 0;
    const newJailAfter = parseInt(document.getElementById('jail-input').value) || 0;
    const newStatus = document.getElementById('status-select').value;
    const newStash = document.getElementById('stash-evidence').value || 'Undefined';
    const newPicture = document.getElementById('picture-of-criminal').value || 'nopp';

    // Base values from charges (recommended totals)
    const baseFine = selectedCharges.reduce((sum, c) => sum + (c.fine || 0), 0);
    const baseJail = selectedCharges.reduce((sum, c) => sum + (c.jail || 0), 0);

    // Discount percentages from inputs
    const fineDiscPct = parseFloat(fineDiscountInput.value) || 0;
    const jailDiscPct = parseFloat(jailDiscountInput.value) || 0;

    // Save everything on the criminal object
    currentCriminal.charges = selectedCharges.slice();
    currentCriminal.status = newStatus;
    currentCriminal.stash = newStash;
    currentCriminal.picture = newPicture;

    currentCriminal.baseFine = baseFine;
    currentCriminal.baseJail = baseJail;
    currentCriminal.fine_discount_percentage = fineDiscPct;
    currentCriminal.jail_discount_percentage = jailDiscPct;
    currentCriminal.total_fine = newFineAfter;
    currentCriminal.total_jail = newJailAfter;

    // Also keep old simple fine/jail fields for list table
    currentCriminal.fine = newFineAfter;
    currentCriminal.jail = newJailAfter;

    // Update row in create-case table
    const tableBody = document.querySelector('#create-case-page .data-table tbody');
    const rows = tableBody.querySelectorAll('tr');
    rows.forEach(row => {
        const cidCell = row.children[0];
        if (
            cidCell.textContent === currentCriminal.metadata?.cid ||
            cidCell.textContent === currentCriminal.citizenid
        ) {
            row.children[2].textContent = newStatus;
            row.children[3].textContent = String(newFineAfter);
            row.children[4].textContent = String(newJailAfter);
        }
    });

    // Sync back into selectedCriminals
    const idx = selectedCriminals.findIndex(c =>
        c.metadata?.cid === currentCriminal.metadata?.cid ||
        c.citizenid === currentCriminal.citizenid
    );
    if (idx !== -1) {
        selectedCriminals[idx] = currentCriminal;
    }

    // Close modal and reset UI state for next time
    document.getElementById('edit-criminal-modal').classList.add('hidden');
    selectedCharges = [];
    selectedChargesContainer.innerHTML = '';
    fineInput.value = 0;
    jailInput.value = 0;
    fineDiscountInput.value = '';
    jailDiscountInput.value = '';
});






        function closeModal() {
            editCriminalModal.classList.add('hidden');
            
            // Reset for safety so next criminal starts clean
            selectedCharges = [];
            selectedChargesContainer.innerHTML = '';
            chargesListContainer.innerHTML = '';
            chargeSearchInput.value = '';

        }
        document.getElementById('close-edit-modal-btn').addEventListener('click', closeModal);
        document.getElementById('close-edit-modal-footer-btn').addEventListener('click', closeModal);


        // --- Event Listeners ---
        chargeSearchInput.addEventListener('input', (e) => renderChargeCards(e.target.value));
        applyJailDiscountBtn.addEventListener('click', () => applyDiscount('jail'));
        applyFineDiscountBtn.addEventListener('click', () => applyDiscount('fine'));
        // This is a placeholder to open the modal for testing.
        // In the real app, you'll call openModal(criminal) from your existing logic.
        if (openEditModalBtn) {
            openEditModalBtn.addEventListener('click', () => openModal(criminal)); 
        }

        if (closeEditModalBtn) closeEditModalBtn.addEventListener('click', closeModal);
        if (closeEditModalFooterBtn) closeEditModalFooterBtn.addEventListener('click', closeModal);

        // --- Initialization ---
        window.openModal = openModal;
        populateStatusOptions();
        renderChargeCards();







        

// --- Citizen Search (inside existing DOMContentLoaded) ---
const citizenSearchModal   = document.getElementById('citizen-search-modal');
const openCitizenSearchBtn = document.getElementById('open-citizen-search');
const closeCitizenBtns     = document.querySelectorAll('#citizen-search-modal .close-modal-btn, #discard-citizen-search');

const executeCitizenSearchBtn = document.getElementById('execute-citizen-search');
const citizenSearchInput      = document.getElementById('citizen-search-input');
const citizenSearchResults    = document.getElementById('citizen-search-results');


// Open citizen search modal from sidebar
if (openCitizenSearchBtn && citizenSearchModal && citizenSearchInput) {
  openCitizenSearchBtn.addEventListener('click', () => {

    citizenSearchModal.classList.remove('hidden');
    citizenSearchInput.focus();
  });
} else {
  console.warn('[MDT] Open button / modal / input missing', {
    openCitizenSearchBtn,
    citizenSearchModal,
    citizenSearchInput,
  });
}

// Close citizen search modal
closeCitizenBtns.forEach(btn => {
  btn.addEventListener('click', () => {

    if (!citizenSearchModal || !citizenSearchInput || !citizenSearchResults) {
      console.warn('[MDT] Close handler: missing elements');
      return;
    }
    citizenSearchModal.classList.add('hidden');
    citizenSearchInput.value = '';
    citizenSearchResults.innerHTML =
      '<p class="empty-state">No data available in table</p>';
  });
});

function isCaseIdQuery(q) {
  // Example: start with "CA" or all digits with length >= 3
  const s = q.trim();
  return s.toUpperCase().startsWith('CA') || /^\d{3,}$/.test(s);
}

// Helper: search cases by ID in RealCaseList
function searchCasesById(query) {
  if (!Array.isArray(window.RealCaseList)) return [];
  const lowerq = query.trim().toLowerCase();
  return window.RealCaseList.filter(c =>
    String(c.id || c.caseid || '').toLowerCase().includes(lowerq)
  );
}

window.closeCitizenSearchModal = function () {
  if (!citizenSearchModal) return;
  citizenSearchModal.classList.add('hidden');
  if (citizenSearchInput) citizenSearchInput.value = '';
  if (citizenSearchResults) {
    citizenSearchResults.innerHTML =
      '<p class="empty-state">No data available in table</p>';
  }
};




// Render a single Case result card into the same panel as citizens
function renderCaseSearchResults(results) {
  const citizenSearchResults = document.getElementById('citizen-search-results');
  if (!citizenSearchResults) return;

  // If you want citizen + case mixed, DO NOT clear here when called after citizens.
  // If you want only cases, keep this clear:
  // citizenSearchResults.innerHTML = '';

  if (!results || results.length === 0) {
    citizenSearchResults.insertAdjacentHTML('beforeend',
      '<p class="empty-state">No cases found matching your search.</p>');
    return;
  }

  // NEW: category heading outside the boxes
  citizenSearchResults.insertAdjacentHTML('beforeend', `
    <div style="margin:10px 0 6px;font-weight:700;font-size:0.9rem;
                text-transform:uppercase;letter-spacing:0.08em;">
      Case
    </div>
  `);

  results.forEach((c) => {
    const id        = c.id || c.caseid || 'N/A';
    const name      = c.name || 'Unnamed Case';
    const status    = c.status || 'Unknown';
    const officer   = c.officerName || 'Unknown Officer';
    const startedAt = c.startedAt || '';

    citizenSearchResults.insertAdjacentHTML('beforeend', `
      <div class="case-card visually-upgraded"
           onclick="window.renderCaseView && window.renderCaseView(${JSON.stringify(id)})"
           style="cursor:pointer;display:flex;align-items:center;gap:16px;border-radius:14px;
                  background:var(--bg-secondary,#23272e);padding:16px 20px;
                  margin-bottom:12px;box-shadow:0 2px 16px 0 rgba(20,30,60,0.18);
                  border:1px solid var(--border-color,#2e3036);">
        <div style="display:flex;flex-direction:column;gap:4px;flex:1;">
          <div style="font-size:1rem;font-weight:500;">Case ID: ${id}</div>
          <div style="font-size:0.9rem;color:var(--text-secondary,#a0a4ac);">
            ${name} • ${status} • ${officer}
          </div>
          <div style="font-size:0.8rem;color:var(--text-secondary,#a0a4ac);">
            ${startedAt}
          </div>
        </div>
      </div>
    `);
  });
}

function renderCaseSearchResults(results) {
  const citizenSearchResults = document.getElementById('citizen-search-results');
  if (!citizenSearchResults) return;

  // If you want citizen + case mixed, DO NOT clear here when called after citizens.
  // If you want only cases, keep this clear:
  // citizenSearchResults.innerHTML = '';

  if (!results || results.length === 0) {
    citizenSearchResults.insertAdjacentHTML('beforeend',
      '<p class="empty-state">No cases found matching your search.</p>');
    return;
  }

  // NEW: category heading outside the boxes
  citizenSearchResults.insertAdjacentHTML('beforeend', `
    <div style="margin:10px 0 6px;font-weight:700;font-size:0.9rem;
                text-transform:uppercase;letter-spacing:0.08em;">
      Case
    </div>
  `);

  results.forEach((c) => {
    const id        = c.id || c.caseid || 'N/A';
    const name      = c.name || 'Unnamed Case';
    const status    = c.status || 'Unknown';
    const officer   = c.officerName || 'Unknown Officer';
    const startedAt = c.startedAt || '';

    citizenSearchResults.insertAdjacentHTML('beforeend', `
      <div class="case-card visually-upgraded"
           onclick="window.renderCaseView && window.renderCaseView(${JSON.stringify(id)})"
           style="cursor:pointer;display:flex;align-items:center;gap:16px;border-radius:14px;
                  background:var(--bg-secondary,#23272e);padding:16px 20px;
                  margin-bottom:12px;box-shadow:0 2px 16px 0 rgba(20,30,60,0.18);
                  border:1px solid var(--border-color,#2e3036);">
        <div style="display:flex;flex-direction:column;gap:4px;flex:1;">
          <div style="font-size:1rem;font-weight:500;">Case ID: ${id}</div>
          <div style="font-size:0.9rem;color:var(--text-secondary,#a0a4ac);">
            ${name} • ${status} • ${officer}
          </div>
          <div style="font-size:0.8rem;color:var(--text-secondary,#a0a4ac);">
            ${startedAt}
          </div>
        </div>
      </div>
    `);
  });
}



function handleCitizenSearch() {


  if (!citizenSearchInput || !citizenSearchResults) {
    console.warn('[MDT] handleCitizenSearch: missing input/results', {
      citizenSearchInput,
      citizenSearchResults,
    });
    return;
  }

  const query = citizenSearchInput.value.trim();


  if (!query) {
 
    citizenSearchResults.innerHTML =
      '<p class="empty-state">Please enter a name or CID to search.</p>';
    return;
  }

  // OPTIONAL: if you don’t want any “Searching…” at all, just delete this line.
  // citizenSearchResults.innerHTML =
  //   '<p class="empty-state">Searching...</p>';

  // Case ID branch
  if (isCaseIdQuery(query)) {


    let caseResults = [];
    if (TESTMODE) {
      
      const lowerq = query.trim().toLowerCase();
      if (Array.isArray(demoCases)) {
        caseResults = demoCases.filter(c =>
          String(c.id || c.caseid || '').toLowerCase().includes(lowerq)
        );
      } else {
        console.warn('[MDT] demoCases is not an array:', demoCases);
      }
    } else {

      caseResults = searchCasesById(query);
    }

    // Clear the citizen “Searching…” text before drawing case results
    citizenSearchResults.innerHTML = '';

    renderCaseSearchResults(caseResults);
    return; // do not run citizen search
  }

  // Citizen branch (unchanged, but note it already clears before rendering)
  if (TESTMODE) {
    const lowerq = query.toLowerCase();

    let results = [];
    try {
      if (!Array.isArray(demoCitizens)) {
        console.error('[MDT] demoCitizens is not an array:', demoCitizens);
      } else {
        results = demoCitizens.filter((civ, idx) => {
          const c = civ.charinfo || {};
          const m = civ.metadata || {};
          const fullName = `${c.firstname || ''} ${c.lastname || ''}`.toLowerCase();
          const fingerprint = `${c.fingerprint || ''}${m.fingerprint || ''}`.toLowerCase();

          const match =
            fullName.includes(lowerq) ||
            (c.firstname || '').toLowerCase().includes(lowerq) ||
            (c.lastname || '').toLowerCase().includes(lowerq) ||
            (civ.citizenid || '').toLowerCase().includes(lowerq) ||
            (c.birthdate || '').includes(lowerq) ||
            fingerprint.includes(lowerq);

          return match;
        });
      }
    } catch (e) {
      console.error('[MDT] Error while filtering demoCitizens:', e);
    }

    window.lastCitizenSearchResults = results || [];
    citizenSearchResults.innerHTML = ''; // this already clears “Searching…”

    if (!results || results.length === 0) {
      citizenSearchResults.innerHTML =
        '<p class="empty-state">No citizens found matching your search.</p>';
    } else {
      if (typeof renderCitizenResults !== 'function') {
        console.error('[MDT] renderCitizenResults is not a function:', renderCitizenResults);
        citizenSearchResults.innerHTML =
          '<p class="empty-state">renderCitizenResults not defined.</p>';
      } else {
        renderCitizenResults(results);
      }
    }
  } else {


    // Show a loader only if you want it:
    citizenSearchResults.innerHTML =
      '<p class="empty-state">Searching citizens...</p>';

    fetch('https://my-mdt/searchCitizens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify({ query }),
    }).catch(err => {
      console.error('[MDT] fetch searchCitizens error:', err);
      citizenSearchResults.innerHTML =
        '<p class="empty-state">Error while searching in database.</p>';
    });
  }
}



// Button click + Enter
if (executeCitizenSearchBtn) {
  executeCitizenSearchBtn.addEventListener('click', () => {

    handleCitizenSearch();
  });
} else {
  console.warn('[MDT] executeCitizenSearchBtn is null, click not attached');
}

if (citizenSearchInput) {
  citizenSearchInput.addEventListener('keyup', (e) => {
    if (e.key === 'Enter') {
      
      handleCitizenSearch();
    }
  });
} else {
  console.warn('[MDT] citizenSearchInput is null, keyup not attached');
}



    executeCitizenSearchBtn.addEventListener('click', handleCitizenSearch);
citizenSearchInput.addEventListener('keyup', e => {
    if (e.key === 'Enter') handleCitizenSearch();
});

if (!TESTMODE) {
    window.addEventListener('message', function(event) {
        const data = event.data;
        if (
            data.type === 'showSearchResults' ||
            data.type === 'showCitizenSearchResults'
        ) {
            renderCitizenResults(data.payload || []);
        }
    });
}

// Optionally populate all citizens on load for demo





// ----- Save Photo URL (unchanged, still works with new UI) -----
window.savePhotoUrl = function (citizenId) {
const input = document.getElementById('edit-photo-url');
if (!input) {
console.error('Photo URL input not found');
return;
}
const newUrl = input.value.trim();
if (!newUrl) {
    return;
}

// Update the photo in the UI immediately
const img = document.querySelector('#citizen-details-panel img.profile-avatar');
if (img) {
    img.src = newUrl;
}

// Send to client.lua via NUI (adjust endpoint if you use a different one)
fetch('https://my-mdt/savePhotoUrl', {
    method: 'POST',
    headers: {
        'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify({
        citizenid: citizenId,
        photourl: newUrl,
    }),
}).catch((err) => {
    console.error('Error sending photo URL to NUI', err);
});
};











    });






// ---- Demo citizens for testing ----













// ----- Cases rendering for citizen -----



// ----- Tabs helper -----
function initCitizenTabs(root, citizenid) {
    const tabs   = root.querySelectorAll('.citizen-tab');
    const panels = root.querySelectorAll('.citizen-tab-panel');

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(t => t.classList.remove('active'));
            panels.forEach(p => p.classList.remove('active'));

            tab.classList.add('active');
            const targetId = tab.getAttribute('data-tab');
            const panel = root.querySelector(`#${targetId}`);
            if (panel) panel.classList.add('active');

            if (targetId === 'tab-cases') {
                window.showCitizenCases(citizenid, root);
            }
        });
    });

    const refreshBtn = root.querySelector('#refresh-cases-btn');
    if (refreshBtn) {
        refreshBtn.onclick = function () {
            window.showCitizenCases(citizenid, root);
        };
    }
}

// ----- Back to search -----
window.returnToResults = function() {
    citizenSearchForm.style.display    = '';
    citizenSearchResults.style.display = '';
    citizenDetailsPanel.style.display  = 'none';
    citizenDetailsPanel.innerHTML      = '';
};


// ----- Search handler -----












// ======================
// GLOBAL STATE
// ======================
let RealCaseList = [];

// ======================
// HELPERS
// ======================
function normalizeCaseFromDb(row) {
    return {
        id: row.caseid,
        name: row.name,
        description: row.description,
        startedAt: row.startedAt,
        status: row.status,
        officerName: row.officerName,
        officerGrade: row.officerGrade,
        fine_discount_percentage: row.fine_discount_percentage || 0,   // case-level
        jail_discount_percentage: row.jail_discount_percentage || 0,   // case-level

        criminals: (row.criminals || []).map(cr => {
            // cr.charges is a STRING in DB -> parse to array
            let charges = [];
            if (typeof cr.charges === 'string' && cr.charges !== '') {
                try {
                    charges = JSON.parse(cr.charges);
                } catch (e) {
                    charges = [];
                }
            }

            return {
                cid: cr.cid,
                info: cr.info,
                status: cr.status || 'Pending',
                stash: cr.stash,
                picture: cr.picture,
                charges,                                     // parsed array

                // per-criminal before / discount / after (from DB JSON)
                baseFine: cr.baseFine || 0,
                baseJail: cr.baseJail || 0,
                fine_discount_percentage: cr.fine_discount_percentage || 0,
                jail_discount_percentage: cr.jail_discount_percentage || 0,
                total_fine: cr.total_fine || 0,
                total_jail: cr.total_jail || 0,

                // values used in cases table (after-discount)
                fine: cr.total_fine || 0,
                jail: cr.total_jail || 0
            };
        }),

        get events() {
            return [
                `Case ${this.id} has been created By ${this.officerName}`
            ];
        }
    };
}







// ======================
// RENDER CASE VIEW
// ======================
function renderCaseView(caseData) {
    if (!caseData) return;

    document.getElementById("case-view-name").textContent = caseData.name;
    document.getElementById("case-view-description").innerHTML = caseData.description;

    document.getElementById("summary-officer-name").textContent = caseData.officerName;
    document.getElementById("summary-officer-grade").textContent = caseData.officerGrade;
    document.getElementById("summary-case-id").textContent = caseData.id;
    document.getElementById("summary-case-started").textContent = caseData.startedAt;

    const statusSpan = document.getElementById("summary-case-status");
    statusSpan.textContent = caseData.status;
    statusSpan.className = "";
    statusSpan.classList.add(
        caseData.status === "Active" ? "status-active" :
        caseData.status === "Inactive" ? "status-inactive" :
        "status-pending"
    );

    const eventsContainer = document.getElementById("case-view-events-list");
    eventsContainer.innerHTML = "";
    (caseData.events || []).forEach(e => {
        const div = document.createElement("div");
        div.className = "case-event-item";
        div.textContent = e;
        eventsContainer.appendChild(div);
    });

    const tbody = document.querySelector("#case-view-criminals-table tbody");
    tbody.innerHTML = "";

(caseData.criminals || []).forEach((crim, index) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td>${crim.cid}</td>
            <td>${crim.info}</td>
            <td>${crim.status}</td>
            <td>$${crim.fine || 0}</td>
            <td>${crim.jail || 0} months</td>
            <td>
                <button class="btn btn-secondary btn-sm view-criminal-btn" data-index="${index}">
                    View
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });

    tbody.querySelectorAll('.view-criminal-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.index);
        const crim = caseData.criminals[idx];
        openModalFromCaseView(crim, caseData);
    });
});

}

function openModalFromCaseView(criminal, caseData) {
    currentCriminal = criminal;
    modalMode = 'view';

    // Name
    criminalNameModal.textContent = criminal.info || '';

    // Status read-only
    statusSelect.value = criminal.status || 'Pending';
    statusSelect.disabled = true;

    // Use stored before / discount / after values from JSON
    const baseFine  = criminal.baseFine  || 0;   // 1850
    const baseJail  = criminal.baseJail  || 0;   // 100
    const discFine  = criminal.fine_discount_percentage  || 0;  // 50
    const discJail  = criminal.jail_discount_percentage  || 0;  // 50
    const afterFine = criminal.total_fine || baseFine;          // 925
    const afterJail = criminal.total_jail || baseJail;          // 50

    // Label: Fine (1850), Jail (100)
    const fineLabel = document.querySelector('label[for="fine-input"]');
    const jailLabel = document.querySelector('label[for="jail-input"]');
    if (fineLabel) fineLabel.textContent = `Fine (${baseFine})`;
    if (jailLabel) jailLabel.textContent = `Jail (${baseJail})`;

    // Inputs: AFTER + % (925 / 50)
    fineInput.value = afterFine;
    jailInput.value = afterJail;
    fineDiscountInput.value = discFine;
    jailDiscountInput.value = discJail;

    // Lock all money/jail/discount fields
    fineInput.disabled = true;
    jailInput.disabled = true;
    fineDiscountInput.disabled = true;
    jailDiscountInput.disabled = true;
    applyFineDiscountBtn.disabled = true;
    applyJailDiscountBtn.disabled = true;

    // Stash & picture read-only
    document.getElementById('stash-evidence').value = criminal.stash || 'Undefined';
    document.getElementById('stash-evidence').disabled = true;
    document.getElementById('picture-of-criminal').value = criminal.picture || 'nopp';
    document.getElementById('picture-of-criminal').disabled = true;

    // Charges badges (already parsed to array in normalizeCaseFromDb)
    selectedCharges = Array.isArray(criminal.charges) ? criminal.charges.slice() : [];
    selectedChargesContainer.innerHTML = '';
    selectedCharges.forEach(charge => {
        const badge = document.createElement('div');
        badge.className = 'selected-charge-badge';
        badge.style.backgroundColor = charge.color || '#444';
        badge.textContent = charge.name;
        selectedChargesContainer.appendChild(badge);
    });

    // Hide charge search and list
    const chargeSearchGroup = document.querySelector('.form-group #charge-search')?.parentElement;
    if (chargeSearchGroup) chargeSearchGroup.style.display = 'none';
    chargesListContainer.innerHTML = '';
    chargeSearchInput.disabled = true;

    // Hide Save button in view mode
    const saveBtn = document.querySelector('.btn-save');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.style.display = 'none';
    }

    editCriminalModal.classList.remove('hidden');
}









// ======================
// RENDER CASES LIST
// ======================
function renderCasesList(cases) {
    const tbody = document.querySelector("#cases-list-table tbody");
    if (!tbody) return;

    tbody.innerHTML = "";

    (cases || []).forEach(c => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td>${c.id}</td>
            <td>${c.name}</td>
            <td>${c.status}</td>
            <td>${c.officerName}</td>
            <td>${c.startedAt}</td>
            <td>
                <button class="btn btn-primary btn-sm open-case-btn">
                    Open Case
                </button>
            </td>
        `;

        const openBtn = tr.querySelector(".open-case-btn");
        openBtn.addEventListener("click", () => {
            renderCaseView(c);
            showPage("case-view");
        });

        tbody.appendChild(tr);
    });
}

// ======================
// NUI MESSAGE HANDLER
// ======================
window.addEventListener('message', function (event) {
    const data = event.data;

    if (data.type === 'mdt:receiveCases') {
        RealCaseList = (data.payload || []).map(normalizeCaseFromDb);
        renderCasesList(RealCaseList);
    }

    if (data.type === 'mdt:openCase') {
        const c = normalizeCaseFromDb(data.payload);
        renderCaseView(c);
        showPage("case-view");
    }

    if (data.type === 'mdt:caseCreated') {
        const newCase = normalizeCaseFromDb(data.payload);
                  // 2) refresh the cases list from server so the new one appears
                  fetch('https://my-mdt/getCases', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json; charset=UTF-8' },
                    body: JSON.stringify({})
                }).catch(err => console.error('MDT getCases after create error', err));
                
    
        // 1) Add or replace in RealCaseList
        const idx = RealCaseList.findIndex(c => c.id === newCase.id);
        if (idx !== -1) {
            RealCaseList[idx] = newCase;
        } else {
            RealCaseList.unshift(newCase); // put on top
        }

        // 2) Re-render cases list
        renderCasesList(RealCaseList);

        // 3) Open that case immediately
        renderCaseView(newCase);
        showPage("case-view");
        
    }
});


// ======================
// INITIAL REQUEST FOR CASES
// ======================
document.addEventListener("DOMContentLoaded", () => {
    // Ask Lua for cases when MDT UI loads
    fetch(`https://my-mdt/getCases`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify({})
    }).catch(e => console.error('getCases NUI error', e));
});




window.showCitizenCases = function(citizenid, root) {
    if (!root) {
        const panel = document.getElementById('citizen-details-panel');
        root = document.querySelector('.citizen-details-page');
    }
    if (!root) return;

    const container = root.querySelector('#cases-panel');
    if (!container) return;

    // Use real cases instead of demo
    const casesForCitizen = (RealCaseList || []).filter(c =>
        Array.isArray(c.criminals) &&
        c.criminals.some(cr => String(cr.cid) === String(citizenid))
    );

    container.innerHTML = '';
    if (casesForCitizen.length === 0) {
        container.innerHTML = '<p class="empty-state">No cases found for this citizen.</p>';
        return;
    }

    casesForCitizen.forEach(k => {
        const row = document.createElement('div');
        row.className = 'case-row';
        row.innerHTML = `
            <div class="case-main">
                <span class="case-title">${k.name}</span>
                <span class="case-meta">ID: ${k.id}</span>
            </div>
            <div class="case-status ${
                k.status === 'Active' ? 'open' :
                k.status === 'Inactive' ? 'closed' :
                'pending'
            }">${k.status}</div>
            <button class="btn btn-sm case-open-btn">Open</button>
        `;

        row.querySelector('.case-open-btn').onclick = function () {
            renderCaseView(k);
            showPage('case-view');
        };

        container.appendChild(row);
    });
};









/*---------------------------*/
/*---------------------------*/
document.addEventListener("DOMContentLoaded", () => {

  /* ================= CONFIG ================= */

  const A4_BKK_URL =
    "https://static.wikia.nocookie.net/subversionrp/images/c/c0/LSPD.png/revision/latest?cb=20200508230916";

  const A4_WIDTH = 650;
  const A4_HEIGHT = 850.44;
  const SCALE = 3;

  /* ================= DOM ================= */

  const btnUpdate = document.getElementById("btn-update");
  const btnExportImg = document.getElementById("btn-export-img");

  const inputTitle = document.getElementById("input-title");
  const inputDate = document.getElementById("input-date");
  const inputImage = document.getElementById("input-image");
  const inputParagraph = document.getElementById("input-paragraph");
  const inputSender = document.getElementById("input-sender");
  const inputReceiver = document.getElementById("input-receiver");

  const a4Title = document.getElementById("a4-title");
  const a4Date = document.getElementById("a4-date");
  const a4Image = document.getElementById("a4-uploaded-image");
  const a4Paragraph = document.getElementById("a4-paragraph");
  const a4Sender = document.getElementById("a4-sender");
  const a4Receiver = document.getElementById("a4-receiver");
  const a4Canvas = document.getElementById("a4-canvas");

  /* ================= HELPERS ================= */

  async function ensureFontLoaded(fontName) {
    try {
      await document.fonts.load(`1em ${fontName}`);
      return true;
    } catch (e) {
      console.warn(`Font ${fontName} failed to load, using fallback.`);
      return false;
    }
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      if (src.startsWith('http')) {
        img.crossOrigin = "anonymous"; 
      }
      img.onload = () => resolve(img);
      img.onerror = (err) => {
        console.error("Failed to load image:", src, err);
        reject(err);
      };
      img.src = src;
    });
  }

  /**
   * Improved Arabic RTL Paragraph Drawing
   */
  function drawParagraph(ctx, text, x, y, maxWidth, maxLines, lineHeight) {
    if (!text) return y;
    
    // Split by lines first to respect user's manual line breaks
    const paragraphs = text.split('\n');
    let currentY = y;
    let totalLines = 0;

    ctx.textAlign = "right";
    ctx.direction = "rtl";

    for (const para of paragraphs) {
      if (totalLines >= maxLines) break;
      
      const words = para.split(' ');
      let line = "";

      for (let n = 0; n < words.length; n++) {
        // For RTL, we build the line by adding words to the FRONT
        // But for canvas fillText with direction='rtl', we should build it normally
        let testLine = line + (line === "" ? "" : " ") + words[n];
        let metrics = ctx.measureText(testLine);
        let testWidth = metrics.width;

        if (testWidth > maxWidth && n > 0) {
          ctx.fillText(line, x, currentY);
          line = words[n];
          currentY += lineHeight;
          totalLines++;
          if (totalLines >= maxLines) break;
        } else {
          line = testLine;
        }
      }
      
      if (totalLines < maxLines) {
        ctx.fillText(line, x, currentY);
        currentY += lineHeight;
        totalLines++;
      }
    }
    
    return currentY;
  }

  /* ================= IMAGE UPLOAD ================= */

  inputImage.addEventListener("change", e => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = ev => {
      a4Image.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });

  /* ================= UPDATE PREVIEW ================= */

  btnUpdate.addEventListener("click", () => {
    a4Title.textContent = inputTitle.value;
    a4Date.textContent = inputDate.value;
    a4Paragraph.textContent = inputParagraph.value;

    a4Sender.innerHTML = `اعداد: <strong>${inputSender.value}</strong>`;
    a4Receiver.innerHTML = `المستلم: <strong>${inputReceiver.value}</strong>`;

    const rect = a4Paragraph.getBoundingClientRect();
    const parent = a4Canvas.getBoundingClientRect();
    const top = rect.bottom - parent.top + 75;

    a4Sender.style.top = `${top}px`;
    a4Receiver.style.top = `${top}px`;
  });

  /* ================= TEXT LIMIT ================= */

  inputParagraph.addEventListener("input", () => {
    const lh = parseFloat(getComputedStyle(inputParagraph).lineHeight);
    if (inputParagraph.scrollHeight > lh * 19) {
      inputParagraph.value = inputParagraph.value.slice(0, -1);
    }
  });

  /* ================= CANVAS GENERATOR ================= */

  async function generateA4Canvas() {
    const canvas = document.createElement("canvas");
    canvas.width = A4_WIDTH * SCALE;
    canvas.height = A4_HEIGHT * SCALE;

    const ctx = canvas.getContext("2d");
    ctx.scale(SCALE, SCALE);

    await ensureFontLoaded('MyCustomFont');

    // Background
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, A4_WIDTH, A4_HEIGHT);

    try {
      const bg = await loadImage(A4_BKK_URL);
      ctx.save();
      ctx.globalAlpha = 0.18;
      ctx.drawImage(bg, (A4_WIDTH - 350) / 2, (A4_HEIGHT - 350) / 2, 350, 350);
      ctx.restore();
      ctx.drawImage(bg, (A4_WIDTH - 65) / 2, 60, 65, 65);
    } catch (e) {
      console.warn("Background image failed to load.");
    }

    // Title / Date
    ctx.fillStyle = "#000";
    ctx.font = "bold 13px 'MyCustomFont', Arial, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(inputTitle.value || "", A4_WIDTH - 40, 40);
    ctx.textAlign = "left";
    ctx.fillText(inputDate.value || "", 40, 40);

    // Header
    ctx.textAlign = "center";
    ctx.font = "700 14px 'MyCustomFont', Arial, sans-serif";
    ctx.fillText("Los Santos Police Department", A4_WIDTH / 2, 145);

    // Report title
    ctx.fillStyle = "red";
    ctx.font = "700 25px 'MyCustomFont', Arial, sans-serif";
    ctx.fillText("تقريـــــر", A4_WIDTH / 2, 220);

    // Paragraph
    ctx.fillStyle = "#000";
    ctx.font = "700 13px 'MyCustomFont', Arial, sans-serif";
    const bottomY = drawParagraph(
      ctx,
      inputParagraph.value,
      A4_WIDTH - 50,
      285,
      A4_WIDTH - 100,
      25, // Increased max lines to fit more text
      22  // Line height
    );

    // Sender / Receiver
    ctx.font = "700 13px 'MyCustomFont', Arial, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(`اعداد: ${inputSender.value || ""}`, A4_WIDTH - 40, bottomY + 40);
    ctx.textAlign = "left";
    ctx.fillText(`المستلم: ${inputReceiver.value || ""}`, 40, bottomY + 40);

    // Uploaded image
    if (a4Image.src && a4Image.src !== "") {
      try {
        const uploaded = await loadImage(a4Image.src);
        ctx.drawImage(uploaded, A4_WIDTH - 120, 80, 80, 80);
      } catch (e) {
        console.warn("Uploaded image failed.");
      }
    }

    return canvas;
  }

  /* ================= EXPORT ================= */

  btnExportImg.addEventListener("click", async () => {
    btnExportImg.disabled = true;
    btnExportImg.textContent = "Generating...";
    
    try {
      const canvas = await generateA4Canvas();
      const dataUrl = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.download = `Warrant_${new Date().getTime()}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      console.error("Export failed:", error);
      // Fallback for tainted canvas
      try {
        const canvas = await generateA4Canvas();
        const win = window.open();
        if (win) {
          win.document.write('<img src="' + canvas.toDataURL() + '" style="border:1px solid #ccc" />');
          win.document.title = "Right click to save";
        }
      } catch (e) {
        alert("Failed to generate image.");
      }
    } finally {
      btnExportImg.disabled = false;
      btnExportImg.textContent = "Download";
    }
  });

});



