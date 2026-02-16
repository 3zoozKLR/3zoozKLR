-- CLIENT.LUA (FULLY FIXED + CLEANED)
-- =================================================================

local QBCore = exports['qb-core']:GetCoreObject()
local isMdtOpen = false

-- ================================================================
-- MAIN MDT VISIBILITY FUNCTION
-- ================================================================
function SetMDTVisible(visible)
    isMdtOpen = visible

    SetNuiFocus(visible, visible)

    SendNUIMessage({
        type = 'setVisible',
        payload = visible
    })

    if visible then
        TriggerServerEvent('mdt:server:getDashboardData')

        Citizen.CreateThread(function()
            Citizen.Wait(300)

            local PlayerData = QBCore.Functions.GetPlayerData()
            local cid = PlayerData.citizenid

            SendNUIMessage({
                type = "setOfficerCid",
                payload = { cid = cid }
            })
            -- request stored profile (avatar + description)
            TriggerServerEvent('my-mdt:server:getOfficerProfile', cid)
        end)
    end
end



RegisterNetEvent('my-mdt:client:receiveOfficerProfile', function(profile)
    print('[my-mdt] receiveOfficerProfile NUI, avatar=', profile and profile.avatar or 'nil')

    SendNUIMessage({
        type = 'setOfficerProfile',
        payload = profile or {}
    })
end)

RegisterNetEvent('my-mdt:client:receiveOfficersList', function(officers)
    SendNUIMessage({
        type = 'setOfficersList',
        payload = officers or {}
    })
end)

-- NUI callback when you open Officers page
RegisterNUICallback('getOfficersList', function(data, cb)
    TriggerServerEvent('my-mdt:server:getOfficersByJob')
    cb({})
end)


-- ================================================================
-- RECEIVE DASHBOARD STATS
-- ================================================================
RegisterNetEvent('mdt:client:receiveDashboardData')
AddEventHandler('mdt:client:receiveDashboardData', function(stats)
    if isMdtOpen then
        SendNUIMessage({
            type = 'updateDashboard',
            payload = stats
        })
    end
end)

-- ================================================================
-- PLAYER SEARCH
-- ================================================================
RegisterNUICallback('searchPlayers', function(data, cb)
    TriggerServerEvent('mymdt:searchPlayers', data)
    cb('ok')
end)

RegisterNetEvent('my-mdt:client:receiveSearchResultsDirect')
AddEventHandler('my-mdt:client:receiveSearchResultsDirect', function(results)
    if isMdtOpen then
        SendNUIMessage({
            type = 'showSearchResults',
            payload = results
        })
    end
end)




RegisterNUICallback('searchCitizens', function(data, cb)
    -- JS sends: body: JSON.stringify(query)
    -- FiveM gives you that as data, wrapped: { data = "Hitler" } or similar
    local query = data and (data.query or data.text or data.data) or data

    TriggerServerEvent('mymdt:searchPlayers', query)
    cb({})
end)



-- ================================================================
-- OPEN MDT VIA EVENT
-- ================================================================
RegisterNetEvent('mdt:open')
AddEventHandler('mdt:open', function()

    local PlayerData = QBCore.Functions.GetPlayerData()
    local jobName = PlayerData.job.name
    
    local hasAccess = false
    if Config.AllowedJobs and #Config.AllowedJobs > 0 then
        for _, allowedJob in ipairs(Config.AllowedJobs) do
            if jobName == allowedJob then
                hasAccess = true
                break
            end
        end
    else
        hasAccess = true
    end

    if not hasAccess then
        return QBCore.Functions.Notify('You do not have access to the MDT.', 'error')
    end

    if not isMdtOpen then
        SetMDTVisible(true)
    end
end)

-- ================================================================
-- ESC KEY CLOSE
-- ================================================================
Citizen.CreateThread(function()
    while true do
        Citizen.Wait(0)

        if isMdtOpen and IsControlJustReleased(0, 322) then
            SetMDTVisible(false)
        end
    end
end)

-- ================================================================
-- /mdt COMMAND
-- ================================================================
RegisterCommand('mdt', function()

    local PlayerData = QBCore.Functions.GetPlayerData()
    local jobName = PlayerData.job.name

    local firstname = PlayerData.charinfo.firstname or ''
    local lastname = PlayerData.charinfo.lastname or ''
    local fullName = firstname .. ' ' .. lastname

    -- Update UI name
    SendNUIMessage({
        type = 'setPlayerName',
        name = fullName
    })

    local hasAccess = false
    if Config.AllowedJobs and #Config.AllowedJobs > 0 then
        for _, allowedJob in ipairs(Config.AllowedJobs) do
            if jobName == allowedJob then
                hasAccess = true
                break
            end
        end
    else
        hasAccess = true
    end

    if not hasAccess then
        return QBCore.Functions.Notify('You do not have access to the MDT.', 'error')
    end

    SetMDTVisible(not isMdtOpen)
end, false)

-- ================================================================
-- CLOSE FROM UI
-- ================================================================
RegisterNUICallback('closeMdt', function(_, cb)
    SetMDTVisible(false)
    cb({ status = 'ok' })
end)

-- ================================================================
-- CRIMINAL EDIT MODAL
-- ================================================================
RegisterNUICallback("openEditCriminal", function(data, cb)
    SendNUIMessage({
        type = "openModal",
        payload = data.criminal
    })
    cb("ok")
end)

-- ================================================================
-- CASE SYSTEM
-- ================================================================
RegisterNUICallback("createCase", function(data, cb)
    TriggerServerEvent("my-mdt:server:createCase", data)
    cb("ok")
end)



RegisterNetEvent("my-mdt:client:receiveCasesList")
AddEventHandler("my-mdt:client:receiveCasesList", function(cases)
    SendNUIMessage({
        type = "loadCases",
        payload = cases
    })
end)

RegisterNUICallback("openCase", function(data, cb)
    TriggerServerEvent("my-mdt:server:getCase", data.caseId)
    cb("ok")
end)

RegisterNetEvent("my-mdt:client:receiveCase")
AddEventHandler("my-mdt:client:receiveCase", function(data)
    SendNUIMessage({
        type = "loadCaseView",
        payload = data
    })
end)



RegisterNUICallback("saveOfficerProfile", function(data, cb)
    -- Get the officer's data (CID, avatar, and description)
    local officerCid = data.cid
    local avatarBase64 = data.avatar  -- Avatar image in base64
    local description = data.description

    -- Send this data to the server to save it in the database
    TriggerServerEvent('my-mdt:server:saveOfficerProfile', officerCid, avatarBase64, description)

    -- Return success status to the UI
    cb("ok")
end)



-- ================================================================
-- CIVILIAN DETAIL VIEW
-- ================================================================
RegisterNetEvent("my-mdt:client:receiveCivilianDetails")
AddEventHandler("my-mdt:client:receiveCivilianDetails", function(civilian, cases)
    SendNUIMessage({
        type = "showCivilianDetails",
        payload = {
            civilian = civilian,
            cases = cases
        }
    })
end)


-- When JS calls fetch("https://my-mdt/getCases")
RegisterNUICallback('getCases', function(data, cb)
    -- Ask server for cases
    TriggerServerEvent('my-mdt:server:getCases')
    cb({})
end)

-- Receive cases from server and forward to JS
RegisterNetEvent('my-mdt:client:receiveCases', function(cases)
    SendNUIMessage({
        type = "mdt:receiveCases",
        payload = cases
    })
end)



RegisterNetEvent('my-mdt:client:caseCreatedNUI', function(caseData)
    SendNUIMessage({
        type = "mdt:caseCreated",
        payload = caseData
    })
end)






-- ================================================================
-- OFFICER PROFILE
-- ================================================================




RegisterNUICallback('saveOfficerProfile', function(data, cb)
    local cid = data.cid or ''
    local avatar = data.avatar or ''
    local description = data.description or ''

    TriggerServerEvent('my-mdt:server:saveOfficerProfile', cid, avatar, description)
    cb({ status = 'ok' })
end)


RegisterNetEvent('my-mdt:client:receiveWarrantSearchResults')
AddEventHandler('my-mdt:client:receiveWarrantSearchResults', function(results)
    if isMdtOpen then
        SendNUIMessage({
            type = 'showWarrantSearchResults',  -- <- this hits your new JS case
            payload = results
        })
    end
end)
