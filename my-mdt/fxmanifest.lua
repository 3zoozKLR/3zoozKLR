fx_version 'cerulean'
game 'gta5'

author '3zoozklr'
description 'MDT/CAD System for FiveM'
version '1.0.0'

ui_page 'index.html'

files {
    'index.html',
    'style.css',
    'script.js',
    'A4_bkk.png',
    'FN_logo_bk.png',
    'fonts/Cairo_VariableFont_slnt_wght.ttf'
}


server_script {
    '@oxmysql/lib/MySQL.lua', 
    'server.lua'              
}

shared_script 'config.lua'
client_script 'client.lua'

dependencies {
    'oxmysql'
}
