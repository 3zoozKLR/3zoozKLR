local QBCore = exports['qb-core']:GetCoreObject()
local officerJobs = Config.PoliceJobs or { 'police' }

----------------------------------------
-- SAFE JSON PARSER
----------------------------------------
local function safeJson(data)
    local ok, decoded = pcall(json.decode, data)
    return ok and decoded or {}
end



----------------------------------------
-- PLAYER SEARCH
----------------------------------------
RegisterNetEvent('mymdt:searchPlayers', function(data, context)
    local src = source

    -- data can be table or string, keep your existing logic
    local q
    if type(data) == "table" then
        q = data.query or data
    elseif type(data) == "string" then
        local ok, decoded = pcall(json.decode, data)
        if ok and type(decoded) == "string" then
            q = decoded
        else
            q = data
        end
    end

    if type(q) ~= "string" then
        print('[my-mdt] searchPlayers got non-string data:', data)
        -- fallback: no results
        TriggerClientEvent('my-mdt:client:receiveSearchResultsDirect', src, {})
        return
    end

    q = q:match("^%s*(.-)%s*$")
    print('[my-mdt] searchPlayers q =', q)

    if q == "" then
        TriggerClientEvent('my-mdt:client:receiveSearchResultsDirect', src, {})
        return
    end

    local search = "%" .. string.lower(q) .. "%"

    local rows = MySQL.query.await([[
        SELECT citizenid, charinfo, metadata, money, job, company
        FROM players
        WHERE 
            LOWER(JSON_UNQUOTE(JSON_EXTRACT(charinfo, '$.firstname'))) LIKE :s
            OR LOWER(JSON_UNQUOTE(JSON_EXTRACT(charinfo, '$.lastname'))) LIKE :s
            OR LOWER(CONCAT(
                JSON_UNQUOTE(JSON_EXTRACT(charinfo, '$.firstname')), ' ',
                JSON_UNQUOTE(JSON_EXTRACT(charinfo, '$.lastname'))
            )) LIKE :s
            OR LOWER(citizenid) LIKE :s
            OR LOWER(JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.fingerprint'))) LIKE :s
        LIMIT 25
    ]], { s = search })

    print('[my-mdt] searchPlayers rows =', rows and #rows or 0)

    local final = {}

    for _, row in ipairs(rows or {}) do
        local char    = safeJson(row.charinfo)
        local meta    = safeJson(row.metadata)
        local money   = safeJson(row.money)
        local job     = safeJson(row.job)
        local company = safeJson(row.company)

        table.insert(final, {
            citizenid = row.citizenid,
            charinfo = {
                firstname = char.firstname or "",
                lastname  = char.lastname or "",
                birthdate = char.birthdate or "",
                gender    = char.gender or "",
            },
            metadata = {
                fingerprint = meta.fingerprint or "",
                cid         = row.citizenid,
            },
            money = {
                bank = money.bank or 0,
            },
            job = {
                name  = job.name or "",
                grade = job.grade and job.grade.name or "N/A",
            },
            company = {
                label = company and company.label or "N/A",
                grade = company and company.grade and company.grade.name or "N/A",
            }
        })
    end

    -- decide which UI to update based on context
    if context == "warrant" then
        TriggerClientEvent('my-mdt:client:receiveWarrantSearchResults', src, final)
    else
        TriggerClientEvent('my-mdt:client:receiveSearchResultsDirect', src, final)
    end
end)









RegisterNUICallback('getWarrantTotals', function(data, cb)
    TriggerServerEvent('my-mdt:getWarrantTotals', data)
    cb({})
end)

RegisterNUICallback('createWarrant', function(data, cb)
    TriggerServerEvent('my-mdt:createWarrant', data)
    cb({})
end)

RegisterNetEvent('my-mdt:client:receiveWarrantTotals', function(payload)
    SendNUIMessage({
        type = 'receiveWarrantTotals',
        payload = payload
    })
end)

RegisterNetEvent("my-mdt:getWarrantTotals", function(data)
    local src = source
    local cid = data.citizenid
    if not cid then return end

    local totals = MySQL.single.await([[
        SELECT 
            COALESCE(SUM(total_jail), 0) AS jail,
            COALESCE(SUM(total_fine), 0) AS fine
        FROM mdt_cases
        WHERE JSON_CONTAINS(criminals, JSON_QUOTE(?), '$[*].cid')
    ]], { cid }) or { jail = 0, fine = 0 }

    local nextId = (MySQL.scalar.await("SELECT COUNT(*) FROM mdt_warrants") or 0) + 1
    local warrant_number = string.format("#%05d", nextId)

    local jobRow = MySQL.single.await("SELECT job FROM players WHERE citizenid = ?", { cid })
    local job = "Unemployed"
    if jobRow and jobRow.job then
        local ok, j = pcall(json.decode, jobRow.job)
        if ok and j then
            job = j.label or j.name or "Unemployed"
        end
    end

    TriggerClientEvent("my-mdt:client:receiveWarrantTotals", src, {
        jail = totals.jail or 0,
        fine = totals.fine or 0,
        warrant_number = warrant_number,
        job = job
    })
end)



RegisterNetEvent("my-mdt:createWarrant", function(data)
    local src = source
    local Player = QBCore.Functions.GetPlayer(src)
    if not Player then return end

    local cid = data.citizenid
    local reason = data.reason or ""
    local procedure = data.procedure or ""
    if not cid or cid == "" then return end

    local nextId = (MySQL.scalar.await("SELECT COUNT(*) FROM mdt_warrants") or 0) + 1
    local warrant_number = string.format("#%05d", nextId)

    local totals = MySQL.single.await([[
        SELECT 
            COALESCE(SUM(total_jail), 0) AS jail,
            COALESCE(SUM(total_fine), 0) AS fine
        FROM mdt_cases
        WHERE JSON_CONTAINS(criminals, JSON_QUOTE(?), '$[*].cid')
    ]], { cid }) or { jail = 0, fine = 0 }

    MySQL.insert.await([[
        INSERT INTO mdt_warrants (
            warrant_number, officer_name, officer_cid,
            citizen_cid, jail, fine, warrant_reason, warrant_procedure
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ]],
    {
        warrant_number,
        (Player.PlayerData.charinfo.firstname or "") ..
            " " .. (Player.PlayerData.charinfo.lastname or ""),
        Player.PlayerData.citizenid,
        cid,
        totals.jail or 0,
        totals.fine or 0,
        reason,
        procedure
    })
end)




----------------------------------------
-- OFFICER PROFILE
----------------------------------------

RegisterNetEvent('my-mdt:server:saveOfficerProfile')
AddEventHandler('my-mdt:server:saveOfficerProfile', function(cid, avatar, description)
    if not cid or cid == '' then
        print('[my-mdt] saveOfficerProfile: missing cid, abort')
        return
    end

    print('[my-mdt] saveOfficerProfile: cid=', cid, 'avatar=', avatar)

    MySQL.update.await([[
        INSERT INTO officer_profiles (cid, avatar_image, description)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE
            avatar_image = VALUES(avatar_image),
            description = VALUES(description),
            created_at = CURRENT_TIMESTAMP
    ]], { cid, avatar or '', description or '' })

    print('[my-mdt] saveOfficerProfile: upsert done for cid', cid)
end)

-- load profile when MDT opens
RegisterNetEvent('my-mdt:server:getOfficerProfile', function(citizenid)
    local src = source
    if not citizenid or citizenid == '' then return end

    local row = MySQL.single.await([[
        SELECT avatar_image, description
        FROM officer_profiles
        WHERE cid = ?
        LIMIT 1
    ]], { citizenid })

    print('[my-mdt] getOfficerProfile: cid=', citizenid, 'row.avatar_image=', row and row.avatar_image or 'nil')

    local profile = {
        avatar = row and row.avatar_image or "",
        description = row and row.description or ""
    }

    TriggerClientEvent('my-mdt:client:receiveOfficerProfile', src, profile)
end)


local function UpdateOfficerStats(cid, jobName, isCase)
    if not cid or cid == '' then return end
    if not jobName or jobName == '' then jobName = 'police' end

    local casesDelta = isCase and 1 or 0
    local reportsDelta = isCase and 0 or 1

    MySQL.update.await([[
        INSERT INTO mdt_officers (cid, job, cases_count, reports_count, last_activity_at)
        VALUES (?, ?, ?, ?, NOW())
        ON DUPLICATE KEY UPDATE
            job = VALUES(job),
            cases_count = cases_count + VALUES(cases_count),
            reports_count = reports_count + VALUES(reports_count),
            last_activity_at = NOW()
    ]], { cid, jobName, casesDelta, reportsDelta })
end



----------------------------------------
-- GENERATE CASE ID
----------------------------------------
local function generateCaseId()
    local chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
    local id = ""
    for i = 1, 10 do
        local randomIndex = math.random(1, #chars)
        id = id .. chars:sub(randomIndex, randomIndex)
    end
    return id
end



----------------------------------------
-- GET OFFICER DETAILS (REAL QB VERSION)
----------------------------------------

local function getOfficerDetails(src)
    local Player = QBCore.Functions.GetPlayer(src)
    if not Player then
        return {
            name = "Unknown Officer",
            grade = "N/A",
            totalCases = 0,
        }
    end

    local charinfo = Player.PlayerData.charinfo
    local job = Player.PlayerData.job

    local firstname = charinfo.firstname or ""
    local lastname = charinfo.lastname or ""

    -- Get how many cases this officer has created
    local count = MySQL.scalar.await(
        "SELECT COUNT(*) FROM mdt_cases WHERE officer_cid = ?",
        { Player.PlayerData.citizenid }
    ) or 0

    return {
        name = firstname .. " " .. lastname,
        grade = job.grade.name or job.grade.level,
        totalCases = count,
        citizenid = Player.PlayerData.citizenid
    }
end



----------------------------------------
-- CREATE CASE (UPDATED FOR NEW DATABASE)
----------------------------------------
RegisterNetEvent('my-mdt:server:createCase', function(data)
    local src = source
    local officer = getOfficerDetails(src)

    local caseId = generateCaseId()
    local timestamp = os.time()
    local now = os.date("%Y-%m-%d %H:%M:%S")

    -- Process criminals with initial fine/jail values
    local cleanCriminals = {}
    local totalFineAmount = 0
    local totalJailTime = 0
    
    for _, c in ipairs(data.criminals or {}) do
    local fineAmount = c.fine or 0          
    local jailTime = c.jail or 0   
    local Player = QBCore.Functions.GetPlayer(source)
    local officerCid = Player.PlayerData.citizenid
    local officerJob = Player.PlayerData.job.name

UpdateOfficerStats(officerCid, officerJob, true)
         

    table.insert(cleanCriminals, {
        cid   = (c.metadata and c.metadata.cid) or c.citizenid,
        info  = ((c.charinfo and c.charinfo.firstname) or "") .. " " .. ((c.charinfo and c.charinfo.lastname) or ""),
        status  = c.status or "Pending",
        stash   = c.stash or "Undefined",
        picture = c.picture or "nopp",
        charges = c.charges and json.encode(c.charges) or "[]",

        -- per-criminal discount data
        baseFine = c.baseFine or 0,
        baseJail = c.baseJail or 0,
        fine_discount_percentage = c.fine_discount_percentage or 0,
        jail_discount_percentage = c.jail_discount_percentage or 0,
        total_fine = c.total_fine or fineAmount,
        total_jail = c.total_jail or jailTime,
    })

    -- if your case totals use raw sum (before discount), use c.baseFine/baseJail here
    totalFineAmount = totalFineAmount + (c.baseFine or fineAmount)
    totalJailTime   = totalJailTime + (c.baseJail or jailTime)
end



    -- Calculate totals (assuming 0% discount initially for case level)
    local totalFine = math.floor(totalFineAmount * (100 - (data.fine_discount_percentage or 0)) / 100)
    local totalJail = math.floor(totalJailTime * (100 - (data.jail_discount_percentage or 0)) / 100)

    local criminalsJson = json.encode(cleanCriminals)
    
    -- Insert into new database structure
    local caseIdResult = MySQL.insert.await([[
        INSERT INTO mdt_cases (
            caseid, name, type, description, officer, officer_grade, 
            timestamp, status, criminals, officer_cid, officer_job,
            created_at, fine_amount, fine_discount_percentage, jail_time, 
            jail_discount_percentage, total_fine, total_jail
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ]], {
        caseId,
        data.name or "",
        data.type or "General",
        data.description or "",
        officer.name or "",
        officer.grade or "",
        timestamp,
        "Active",
        criminalsJson,
        officer.citizenid or "",
        officer.job or "police",
        now,
        totalFineAmount,
        data.fine_discount_percentage or 0,
        totalJailTime,
        data.jail_discount_percentage or 0,
        totalFine,
        totalJail
    })

    -- Add event log (assuming mdt_events table exists)
    MySQL.insert.await([[
        INSERT INTO mdt_events (case_id, officer_name, action_type, action_details, created_at)
        VALUES (?, ?, ?, ?, ?)
    ]], {
        caseId,
        officer.name,
        "CREATE",
        "Case created with fine: $" .. totalFine .. ", jail: " .. totalJail .. "m",
        now
    })

    local caseForNui = {
    caseid       = caseId,
    name         = data.name or "",
    description  = data.description or "",
    startedAt    = os.date("%d %b %Y, %I:%M %p", timestamp),
    status       = "Active",
    officerName  = officer.name or "",
    officerGrade = officer.grade or "",
    criminals    = cleanCriminals,  -- same table you json.encode()'d
    }
    TriggerClientEvent('my-mdt:client:caseCreatedNUI', src, caseForNui)

-- send to NUI for the source player

    -- Return new case data to client
    TriggerClientEvent("my-mdt:client:caseCreated", src, {
        id = caseId,
        caseid = caseId,
        name = data.name,
        type = data.type or "General",
        description = data.description,
        criminals = cleanCriminals,
        status = "Active",
        officer = officer.name,
        officer_grade = officer.grade,
        officer_cid = officer.citizenid,
        officer_job = officer.job or "police",
        timestamp = timestamp,
        created_at = now,
        fine_amount = totalFineAmount,
        fine_discount_percentage = data.fine_discount_percentage or 0,
        jail_time = totalJailTime,
        jail_discount_percentage = data.jail_discount_percentage or 0,
        total_fine = totalFine,
        total_jail = totalJail,
        events = { "Case " .. caseId .. " created by " .. officer.name }
    })
end)


RegisterNetEvent('my-mdt:server:getOfficersByJob', function()
    local src = source
    local Player = QBCore.Functions.GetPlayer(src)
    if not Player then return end

    local jobName = Player.PlayerData.job.name   -- e.g. "police"
    print('[my-mdt] getOfficersByJob: job =', jobName)

    local rows = MySQL.query.await([[
SELECT 
    p.citizenid AS cid,
    JSON_UNQUOTE(JSON_EXTRACT(p.job, '$.name')) AS job,
    JSON_UNQUOTE(JSON_EXTRACT(p.charinfo, '$.firstname')) AS firstname,
    JSON_UNQUOTE(JSON_EXTRACT(p.charinfo, '$.lastname'))  AS lastname,
    COALESCE(m.cases_count, 0) AS cases_count,
    COALESCE(m.reports_count, 0) AS reports_count,
    COALESCE(m.last_activity_at, 'N/A') AS last_activity_at,
    COALESCE(op.avatar_image, 'FN_logo_bk.png') AS avatar_image
FROM players p
LEFT JOIN mdt_officers m ON m.cid = p.citizenid
LEFT JOIN officer_profiles op ON op.cid = p.citizenid
WHERE JSON_UNQUOTE(JSON_EXTRACT(p.job, '$.name')) = ?;
]], { jobName })


    print('[my-mdt] getOfficersByJob rows =', rows and #rows or 0)

    TriggerClientEvent('my-mdt:client:receiveOfficersList', src, rows or {})
end)




----------------------------------------
-- GET ALL CASES FOR CASE LIST PAGE
----------------------------------------
RegisterNetEvent("my-mdt:server:getAllCases", function()
    local src = source

    local result = MySQL.query.await("SELECT * FROM mdt_cases ORDER BY timestamp DESC")

    for _, c in ipairs(result) do
        c.criminals = json.decode(c.criminals or "[]")
    end

    TriggerClientEvent("my-mdt:client:receiveCasesList", src, result)
end)


RegisterNetEvent('my-mdt:server:getCases', function()
    local src = source

    local result = MySQL.query.await([[
        SELECT caseid, name, description, officer, officer_grade, status,
               timestamp, criminals, fine_amount, jail_time
        FROM mdt_cases
        ORDER BY created_at DESC
        LIMIT 100
    ]])

    local cases = {}

    for _, row in ipairs(result or {}) do
        local criminals = {}
        if row.criminals and row.criminals ~= "" then
            criminals = json.decode(row.criminals) or {}
        end

table.insert(cases, {
    caseid                   = row.caseid,
    name                     = row.name,
    description              = row.description,
    startedAt                = os.date("%d %b %Y, %I:%M %p", row.timestamp),
    status                   = row.status or "Undefined",
    officerName              = row.officer,
    officerGrade             = row.officer_grade,
    fine_discount_percentage = row.fine_discount_percentage or 0,
    jail_discount_percentage = row.jail_discount_percentage or 0,
    criminals                = json.decode(row.criminals or "[]") or {}
})

    end

    TriggerClientEvent('my-mdt:client:receiveCases', src, cases)
end)



----------------------------------------
-- DASHBOARD DATA
----------------------------------------
RegisterNetEvent("mdt:server:getDashboardData", function()
    local src = source

    local totalCases = MySQL.scalar.await("SELECT COUNT(*) FROM mdt_cases") or 0
    local openCases = MySQL.scalar.await("SELECT COUNT(*) FROM mdt_cases WHERE status = 'Active'") or 0
    local closedCases = MySQL.scalar.await("SELECT COUNT(*) FROM mdt_cases WHERE status = 'Closed'") or 0

    TriggerClientEvent("mdt:client:receiveDashboardData", src, {
        totalCases = totalCases,
        openCases = openCases,
        closedCases = closedCases
    })
end)


RegisterNetEvent("my-mdt:server:getCivilianDetails", function(citizenid)
    local src = source

    -- 1. Get player info
    local row = MySQL.single.await([[
        SELECT citizenid, charinfo, metadata, job, money
        FROM players
        WHERE citizenid = ?
    ]], { citizenid })

    if not row then
        TriggerClientEvent("my-mdt:client:receiveCivilianDetails", src, nil)
        return
    end

    local char = json.decode(row.charinfo)
    local meta = json.decode(row.metadata)
    local job = json.decode(row.job)
    local money = json.decode(row.money)

    local civilian = {
        citizenid = citizenid,
        firstname = char.firstname or "",
        lastname = char.lastname or "",
        birthdate = char.birthdate or "",
        gender = char.gender or 0,
        fingerprint = meta.fingerprint or "",
        bank = money.bank or 0,
        job = job.name or "Unemployed",
        jobGrade = job.grade and job.grade.name or "N/A"
    }

    -- 2. Get this civilian's cases
    local cases = MySQL.query.await([[
        SELECT caseid, name, status, timestamp
        FROM mdt_cases
        WHERE JSON_CONTAINS(criminals, JSON_QUOTE(?), '$[*].cid')
    ]], { citizenid })

    for _, c in ipairs(cases) do
        c.date = os.date("%Y/%m/%d : %H:%M:%S", c.timestamp)
    end

    -- Send everything back to client
    TriggerClientEvent("my-mdt:client:receiveCivilianDetails", src, civilian, cases)
end)



