<?php

/**
 * Mock contact-form submissions, in the JSON shape the form posts. Used by
 * tools/preview-emails.php (the design previews) and by the PHPUnit tests, so
 * what is reviewed by eye is what is tested. Nobody here is real.
 */

declare(strict_types=1);

$longMessage = <<<'TEXT'
    Hi Christian,

    I run operations for a regional property-maintenance company (about 45 field technicians across three offices). I found Solid Code Solutions through the Street Cat Clinic case study and I think we have a similar problem at a bigger scale, so I'm going to give you more detail than you probably want.

    How the work runs today:
    - Tenants and property managers call or email a shared inbox. A dispatcher copies each request into a Google Sheet with about 30 columns.
    - Each morning the dispatcher sorts the sheet by zip code and texts technicians their jobs one by one.
    - Technicians write notes and parts on paper. Someone types them in at the end of the week, and that is what our invoices are built from.
    - Property managers call us to ask for status, because they have no way to look it up.

    What keeps going wrong:
    1. Requests get lost when two people edit the sheet at once. We had 14 of those last quarter that we know about.
    2. Invoices go out seven to ten days after the work, because of the paper step.
    3. Nobody can say how many open jobs a technician has without counting rows.
    4. Our biggest client asked for a monthly report by building. It takes my office manager most of two days to assemble.

    What I think we need (tell me if I'm wrong):
    - An intake form and an internal screen that replace the sheet, with one record per job and a clear status.
    - A phone-friendly view for technicians: today's jobs, notes, photos and parts used.
    - A simple portal where a property manager sees their own buildings and nothing else.
    - Invoices generated from the completed job, exported to QuickBooks Online. We are not looking to replace QuickBooks.
    - The monthly report by building, without the two days.

    Things you should know before you say yes:
    - We tried an off-the-shelf field-service product last year and dropped it after four months. It assumed one technician per job and we often send two. That is the kind of detail I'm worried about.
    - Our current sheet is here if it helps you size this, with the tenant names removed: https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKL/edit?usp=sharing&ouid=110234567890123456789&rtpof=true&sd=true
    - The internal job code format is fixed by our largest client and looks like this: PM-2026-NORTHEAST-BLDG0417-UNIT22B-HVAC-EMERGENCY-AFTERHOURS-0000183742. It has to survive whatever we build.
    - We would want to start with one office (the smallest, eleven technicians) and add the other two once it works.
    - I have budget approved for this fiscal year, and I'd rather do a small first version properly than everything at once.

    Could we set up a call the week of the 14th? Mornings Eastern are best. I can bring our dispatcher and our office manager, since they will be the ones living in it.

    Thanks for reading all of this,
    Priya
    TEXT;

return [
    'inquiry-custom-software' => [
        'title' => 'Legitimate custom software inquiry',
        'input' => [
            'name' => 'María Fernández',
            'email' => 'maria.fernandez@coastalvetgroup.example',
            'company' => 'Coastal Veterinary Group',
            'service' => 'custom-software',
            'message' => "Hello,\n\nWe run three veterinary clinics and schedule surgeries in a shared spreadsheet. Double bookings happen every week, and the front desk can't see which rooms are free.\n\nWe need a booking system our staff can use from the front desk and from their phones, with a waiting list and reminders for clients. It should work alongside the records software we already have.\n\nCould you tell us how you would approach this and what a first version might cost?",
            'phone' => ['digits' => '13055550142', 'dialCode' => '1', 'display' => '+1 (305) 555-0142'],
            'confirm' => true,
        ],
    ],

    'inquiry-minimal' => [
        'title' => 'Legitimate inquiry with optional information missing',
        'input' => [
            'name' => 'Sam Lee',
            'email' => 'samlee.builds@gmail.example',
            'company' => '',
            'service' => 'not-sure',
            'message' => "I have an idea for a tool that tracks equipment loans at our community workshop. I'm not sure whether it should be a website or an app. Can we talk it through?",
            'phone' => null,
            'confirm' => true,
        ],
    ],

    'suspected-solicitation' => [
        'title' => 'Suspected marketing solicitation',
        'input' => [
            'name' => 'David Miller',
            'email' => 'david.miller.seo@outreachmail.example',
            'company' => 'RankBoost Digital Marketing',
            'service' => 'website',
            'message' => "Hello Business Owner,\n\nI hope this message finds you well. I was reviewing your website solidcodesolutionsllc.com and noticed several issues that are hurting your Google rankings.\n\nWe are a digital marketing agency with 10 years of experience. We can get you on the first page of Google with our affordable SEO packages, starting at \$199/month, with guaranteed results.\n\nCan I send you a free website audit report? See our work at https://rankboost-digital.example/portfolio?utm_source=contact and http://bit.ly/3xAmPlE\n\nReply YES and I will share our price list.",
            'phone' => ['digits' => '919876543210', 'dialCode' => '91', 'display' => '+91 98765-43210'],
            'confirm' => true,
        ],
    ],

    'inquiry-long-message' => [
        'title' => 'Submission containing a lengthy message',
        'input' => [
            'name' => 'Priya Raghunathan',
            'email' => 'priya.r@northeastpropertycare.example',
            'company' => 'Northeast Property Care',
            'service' => 'internal-tools',
            'message' => $longMessage,
            'phone' => ['digits' => '16175550117', 'dialCode' => '1', 'display' => '+1 (617) 555-0117'],
            'confirm' => true,
        ],
    ],
];
