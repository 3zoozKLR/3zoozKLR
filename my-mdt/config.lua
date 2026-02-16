Config = {}

-- List of jobs that are allowed to open the MDT.
-- Use the job name (e.g., 'police', 'ambulance', 'mechanic').
-- Set to nil or an empty table {} to allow all jobs.
Config.AllowedJobs = {
    'police',
    'cia'
}

-- Status options for the criminal record
Config.StatusOptions = {
    'Undefined',
    'Guilty',
    'Processed',
    'Released',
    'Wanted',
}

-- Charges configuration
-- Structure:
-- [Category_Name] = {
--     color = 'css_color_code_or_name',
--     charges = {
--         [Charge_Name] = {
--             jail = 0, -- in months
--             fine = 0,
--         },
--     },
-- },

Config.Charges = {
    ['المخالفات العامة'] = { 
        color = 'green',
        charges = {
            ['قطع الإشارة'] = { jail = 0, fine = 500 },
            ['تجاوز السرعة'] = { jail = 0, fine = 1500 },
            ['عكس سير'] = { jail = 0, fine = 1500 },
            ['عدم استخدام انوار مركبة'] = { jail = 0, fine = 1500 },
            ['القيادة المتهورة'] = { jail = 0, fine = 3500 }, 
            ['عدم حمل الهوية'] = { jail = 0, fine = 5000 }, 
            ['عدم رخصة قيادة'] = { jail = 0, fine = 2500 }, 
            ['عدم الالتزام بالطرق المحدده'] = { jail = 0, fine = 10000 }, 
            ['الإشتباك بالأيدي'] = { jail = 2, fine = 5000 },
            ['مخالفة الذوق العام'] = { jail = 0, fine = 6000 },
            ['ازعاج المواطنين'] = { jail = 0, fine = 3500 },
            ['ازعاج سلطات'] = { jail = 5, fine = 7500 },
            ['الكذب على رجال الامن'] = { jail = 3, fine = 5000 },
            ['إهانة رجل الشرطة او رجل الاسعاف'] = { jail = 10, fine = 8000 },
            ['الاستهزاء برجال الامن'] = { jail = 10, fine = 8000 },
            ['التدخل في شؤون الشرطة'] = { jail = 5, fine = 10000 },
            ['الابتزاز'] = { jail = 5, fine = 5000 },
            ['بلاغ كاذب'] = { jail = 5, fine = 10000 },
            ['الرشوة'] = { jail = 3, fine = 5000 },
            ['التحرش'] = { jail = 3, fine = 5000 },
            ['شهادة زور'] = { jail = 5, fine = 5000 },
        },
    },
    ['الجناية'] = { 
        color = 'red',
        charges = {
            ['الهروب من عناصر الشرطة'] = { jail = 5, fine = 10000 },
            ['عدم انصياع لأوامر الشرطة'] = { jail = 5, fine = 10000 },
            ['تدمير ممتلكات الدولة'] = { jail = 3, fine = 3000 },
            ['حمل سلاح ناري'] = { jail = 5, fine = 7500 },
            ['سلاح غير قانوني ( السلاح الثقيل )'] = { jail = 6, fine = 10000 }, 
            ['اخراج السلاح'] = { jail = 0, fine = 7500 }, 
            ['امشاط سلاح'] = { jail = 0, fine = 5000 }, 
            ['عدم حمل رخصه صيد'] = { jail = 0, fine = 3000 },
            ['حيازة الممنوعات'] = { jail = 5, fine = 5000 },
            ['تجارة الممنوعات'] = { jail = 10, fine = 7500 },
            ['اطلاق نار'] = { jail = 5, fine = 2500 }, 
            ['اصابة عسكري'] = { jail = 7, fine = 3500 }, 
            ['محاولة قتل عسكري'] = { jail = 10, fine = 500 },
            ['قتل عسكري'] = { jail = 11, fine = 10000 },
            ['محاولة اختطاف'] = { jail = 9, fine = 5000 },
            ['اختطاف'] = { jail = 8, fine = 5000 },
            ['محاولة تهريب من السجن'] = { jail = 10, fine = 5000 },
            ['الهروب من السجن'] = { jail = 15, fine = 5000 },
            ['تهريب مجرم او سجين'] = { jail = 10, fine = 5000 },
            ['سرقة مواطن'] = { jail = 10, fine = 6000 },
            ['تهديد عسكري'] = { jail = 9, fine = 6000 },
            ['تهديد مواطن'] = { jail = 10, fine = 6000 },
            ['انتحال شخصية محامي'] = { jail = 20, fine = 25000 },
            ['سرقة سيارة'] = { jail = 4, fine = 4000 },
            ['سرقة بقالة'] = { jail = 10, fine = 25000 },
            ['سرقة منزل'] = { jail = 13, fine = 5000 },
            ['سرقة شاحنه البنك'] = { jail = 20, fine = 7500 },
            ['سرقة مصرف'] = { jail = 25, fine = 11000 },
            ['سرقة بوبكات'] = { jail = 30, fine = 12500 },
            ['سرقة محل المجوهرات'] = { jail = 35, fine = 15000 },
            ['سرقة بنك بوليتو'] = { jail = 45, fine = 25000 },
            ['سرقة بنك بوليتو'] = { jail = 55, fine = 45000 },
        },
    },
}

return Config
