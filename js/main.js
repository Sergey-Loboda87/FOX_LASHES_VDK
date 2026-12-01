//++ Лобода С.А., 01.12.2026
/* ==========================================================================
   FOX_LASHES_VDK — поведение страницы
   Без jQuery и slick: мобильное меню, модальные окна, карусель работ.
   ========================================================================== */
(function () {
    'use strict';

    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    /* ---------- Шапка: тень при прокрутке ---------- */
    var header = document.querySelector('.site-header');

    if (header) {
        var onScroll = function () {
            header.classList.toggle('is-scrolled', window.scrollY > 8);
        };

        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
    }

    /* Плавающая кнопка WhatsApp появляется после первого экрана */
    var whatsappFab = document.querySelector('.whatsapp-fab');

    if (whatsappFab) {
        var syncFab = function () {
            whatsappFab.classList.toggle('is-visible', window.scrollY > 420);
        };

        syncFab();
        window.addEventListener('scroll', syncFab, { passive: true });
    }

    /* ---------- Мобильное меню ---------- */
    var nav = document.getElementById('site-nav');
    var navToggle = document.querySelector('.nav-toggle');

    if (nav && navToggle) {
        var setNav = function (open) {
            nav.classList.toggle('is-open', open);
            navToggle.setAttribute('aria-expanded', String(open));
            navToggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
        };

        navToggle.addEventListener('click', function () {
            setNav(!nav.classList.contains('is-open'));
        });

        nav.querySelectorAll('a').forEach(function (link) {
            link.addEventListener('click', function () {
                setNav(false);
            });
        });

        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && nav.classList.contains('is-open')) {
                setNav(false);
                navToggle.focus();
            }
        });

        window.addEventListener('resize', function () {
            if (window.innerWidth > 940) {
                setNav(false);
            }
        });
    }

    /* ---------- Модальные окна на <dialog> ---------- */
    var dialogs = Array.prototype.slice.call(document.querySelectorAll('dialog.modal'));

    var closeDialog = function (dialog) {
        if (!dialog) {
            return;
        }

        if (typeof dialog.close === 'function' && dialog.open) {
            dialog.close();
        } else {
            dialog.removeAttribute('open');
            syncBodyLock();
        }
    };

    var syncBodyLock = function () {
        var hasOpenDialog = document.querySelector('dialog[open]');
        document.body.classList.toggle('has-modal', Boolean(hasOpenDialog));
    };

    document.querySelectorAll('[data-dialog]').forEach(function (trigger) {
        trigger.addEventListener('click', function () {
            var dialog = document.getElementById(trigger.getAttribute('data-dialog'));

            if (!dialog) {
                return;
            }

            var content = dialog.querySelector('.modal__content');

            if (content) {
                content.scrollTop = 0;
            }

            if (typeof dialog.showModal === 'function' && !dialog.open) {
                dialog.showModal();
            } else {
                dialog.setAttribute('open', '');
            }

            syncBodyLock();
        });
    });

    dialogs.forEach(function (dialog) {
        dialog.querySelectorAll('[data-close]').forEach(function (button) {
            button.addEventListener('click', function () {
                closeDialog(dialog);
            });
        });

        /* Клик по затемнённому фону закрывает окно */
        dialog.addEventListener('click', function (event) {
            if (event.target === dialog) {
                closeDialog(dialog);
            }
        });

        dialog.addEventListener('close', syncBodyLock);
    });

    /* ---------- Карусель работ ---------- */
    var carousel = document.querySelector('[data-carousel]');

    if (carousel) {
        var viewport = carousel.querySelector('[data-carousel-viewport]');
        var track = viewport ? viewport.querySelector('.carousel__track') : null;
        var slides = track ? Array.prototype.slice.call(track.children) : [];
        var prevButton = carousel.querySelector('[data-carousel-prev]');
        var nextButton = carousel.querySelector('[data-carousel-next]');
        var dotsWrap = carousel.querySelector('[data-carousel-dots]');
        var toggleButton = carousel.querySelector('[data-carousel-toggle]');

        if (viewport && slides.length) {
            var dots = [];
            var activeIndex = 0;
            var direction = 1;
            var paused = false;
            var userPaused = false;
            var autoTimer = null;
            var resumeTimer = null;
            var scrollFrame = null;

            var viewportCenter = function () {
                var rect = viewport.getBoundingClientRect();
                return rect.left + rect.width / 2;
            };

            var nearestIndex = function () {
                var center = viewportCenter();
                var best = 0;
                var bestDistance = Infinity;

                slides.forEach(function (slide, index) {
                    var rect = slide.getBoundingClientRect();
                    var distance = Math.abs(rect.left + rect.width / 2 - center);

                    if (distance < bestDistance) {
                        bestDistance = distance;
                        best = index;
                    }
                });

                return best;
            };

            var maxScroll = function () {
                return Math.max(0, viewport.scrollWidth - viewport.clientWidth);
            };

            var scrollToIndex = function (index, smooth) {
                var slide = slides[index];

                if (!slide) {
                    return;
                }

                var viewportRect = viewport.getBoundingClientRect();
                var slideRect = slide.getBoundingClientRect();
                var target = viewport.scrollLeft
                    + (slideRect.left + slideRect.width / 2)
                    - (viewportRect.left + viewport.clientWidth / 2);

                viewport.scrollTo({
                    left: Math.min(Math.max(target, 0), maxScroll()),
                    behavior: smooth && !reduceMotion.matches ? 'smooth' : 'auto'
                });
            };

            var update = function () {
                activeIndex = nearestIndex();

                slides.forEach(function (slide, index) {
                    slide.classList.toggle('is-active', index === activeIndex);
                });

                dots.forEach(function (dot, index) {
                    var isActive = index === activeIndex;
                    dot.classList.toggle('is-active', isActive);

                    if (isActive) {
                        dot.setAttribute('aria-current', 'true');
                    } else {
                        dot.removeAttribute('aria-current');
                    }
                });
            };

            var queueUpdate = function () {
                if (scrollFrame) {
                    return;
                }

                scrollFrame = window.requestAnimationFrame(function () {
                    update();
                    scrollFrame = null;
                });
            };

            /* Точки навигации */
            if (dotsWrap) {
                dots = slides.map(function (slide, index) {
                    var dot = document.createElement('button');
                    dot.type = 'button';
                    dot.className = 'carousel__dot';
                    dot.setAttribute('aria-label', 'Работа ' + (index + 1));
                    dot.addEventListener('click', function () {
                        scrollToIndex(index, true);
                    });
                    dotsWrap.appendChild(dot);
                    return dot;
                });
            }

            viewport.addEventListener('scroll', queueUpdate, { passive: true });

            if (prevButton) {
                prevButton.addEventListener('click', function () {
                    scrollToIndex(Math.max(0, activeIndex - 1), true);
                });
            }

            if (nextButton) {
                nextButton.addEventListener('click', function () {
                    scrollToIndex(Math.min(slides.length - 1, activeIndex + 1), true);
                });
            }

            viewport.addEventListener('keydown', function (event) {
                if (event.key === 'ArrowRight') {
                    event.preventDefault();
                    scrollToIndex(Math.min(slides.length - 1, activeIndex + 1), true);
                } else if (event.key === 'ArrowLeft') {
                    event.preventDefault();
                    scrollToIndex(Math.max(0, activeIndex - 1), true);
                }
            });

            if (toggleButton) {
                toggleButton.hidden = reduceMotion.matches;

                toggleButton.addEventListener('click', function () {
                    userPaused = !userPaused;
                    toggleButton.setAttribute('aria-pressed', String(userPaused));
                    toggleButton.setAttribute('aria-label',
                        userPaused ? 'Запустить автопрокрутку' : 'Пауза автопрокрутки');
                });
            }

            /* Автопрокрутка «туда-обратно» */
            var autoStep = function () {
                if (paused || userPaused || document.hidden || document.querySelector('dialog[open]')) {
                    return;
                }

                if (activeIndex >= slides.length - 1) {
                    direction = -1;
                } else if (activeIndex <= 0) {
                    direction = 1;
                }

                scrollToIndex(activeIndex + direction, true);
            };

            var stopAuto = function () {
                if (autoTimer) {
                    window.clearInterval(autoTimer);
                    autoTimer = null;
                }
            };

            var startAuto = function () {
                stopAuto();

                if (reduceMotion.matches) {
                    return;
                }

                autoTimer = window.setInterval(autoStep, 4500);
            };

            var pauseTemporarily = function () {
                paused = true;
                window.clearTimeout(resumeTimer);
                resumeTimer = window.setTimeout(function () {
                    paused = false;
                }, 6000);
            };

            /* На устройствах с мышью ставим на паузу при наведении */
            if (window.matchMedia('(hover: hover)').matches) {
                carousel.addEventListener('pointerenter', function () {
                    paused = true;
                });

                carousel.addEventListener('pointerleave', function () {
                    paused = false;
                });
            }

            viewport.addEventListener('pointerdown', pauseTemporarily, { passive: true });

            carousel.addEventListener('focusin', function () {
                paused = true;
            });

            carousel.addEventListener('focusout', function () {
                paused = false;
            });

            /* Пересчёт активного слайда и позиции при изменении размеров */
            var resizeTimer = null;

            window.addEventListener('resize', function () {
                window.clearTimeout(resizeTimer);
                resizeTimer = window.setTimeout(function () {
                    scrollToIndex(activeIndex, false);
                    update();
                }, 150);
            });

            if (typeof reduceMotion.addEventListener === 'function') {
                reduceMotion.addEventListener('change', function () {
                    if (toggleButton) {
                        toggleButton.hidden = reduceMotion.matches;
                    }

                    if (reduceMotion.matches) {
                        stopAuto();
                    } else {
                        startAuto();
                    }
                });
            }

            update();
            startAuto();

            /* Первый слайд уже отцентрирован отступами трека, но после
               загрузки изображений и шрифтов позиция может сдвинуться. */
            window.addEventListener('load', function () {
                scrollToIndex(activeIndex, false);
                update();
            });
        }
    }

    /* ---------- Лайтбокс портфолио ---------- */
    var lightbox = document.getElementById('lightbox');
    var lightboxSlides = document.querySelectorAll('.slide');

    if (lightbox && lightboxSlides.length) {
        var lightboxImg = lightbox.querySelector('.lightbox__img');
        var lightboxCounter = lightbox.querySelector('[data-lightbox-counter]');
        var lightboxPrev = lightbox.querySelector('[data-lightbox-prev]');
        var lightboxNext = lightbox.querySelector('[data-lightbox-next]');
        var lightboxClose = lightbox.querySelector('[data-lightbox-close]');
        var lightboxFrame = lightbox.querySelector('.lightbox__frame');
        var preloaded = {};
        var lightboxIndex = 0;

        var lightboxItems = Array.prototype.map.call(lightboxSlides, function (slide, index) {
            var image = slide.querySelector('img');

            slide.setAttribute('role', 'button');
            slide.setAttribute('tabindex', '0');
            slide.setAttribute('aria-label', 'Открыть работу ' + (index + 1));

            return {
                src: image ? image.getAttribute('src') : '',
                alt: image ? (image.getAttribute('alt') || 'Работа мастера') : 'Работа мастера'
            };
        });

        var preloadLightboxImage = function (index) {
            var item = lightboxItems[index];

            if (!item || !item.src || preloaded[item.src]) {
                return;
            }

            var preload = new Image();
            preload.src = item.src;
            preloaded[item.src] = preload;
        };

        var renderLightbox = function () {
            var item = lightboxItems[lightboxIndex];

            if (!item || !lightboxImg) {
                return;
            }

            lightboxImg.setAttribute('src', item.src);
            lightboxImg.setAttribute('alt', item.alt);

            if (lightboxCounter) {
                lightboxCounter.textContent = (lightboxIndex + 1) + ' / ' + lightboxItems.length;
            }

            preloadLightboxImage((lightboxIndex + 1) % lightboxItems.length);
            preloadLightboxImage((lightboxIndex - 1 + lightboxItems.length) % lightboxItems.length);
        };

        var openLightbox = function (index) {
            lightboxIndex = index;
            renderLightbox();

            if (typeof lightbox.showModal === 'function' && !lightbox.open) {
                lightbox.showModal();
            } else {
                lightbox.setAttribute('open', '');
            }

            syncBodyLock();
        };

        var closeLightbox = function () {
            if (typeof lightbox.close === 'function' && lightbox.open) {
                lightbox.close();
            } else {
                lightbox.removeAttribute('open');
                syncBodyLock();
            }
        };

        var moveLightbox = function (step) {
            lightboxIndex = (lightboxIndex + step + lightboxItems.length) % lightboxItems.length;
            renderLightbox();
        };

        Array.prototype.forEach.call(lightboxSlides, function (slide, index) {
            slide.addEventListener('click', function () {
                openLightbox(index);
            });

            slide.addEventListener('keydown', function (event) {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    openLightbox(index);
                }
            });
        });

        if (lightboxPrev) {
            lightboxPrev.addEventListener('click', function () {
                moveLightbox(-1);
            });
        }

        if (lightboxNext) {
            lightboxNext.addEventListener('click', function () {
                moveLightbox(1);
            });
        }

        if (lightboxClose) {
            lightboxClose.addEventListener('click', closeLightbox);
        }

        if (lightboxFrame) {
            lightboxFrame.addEventListener('click', function (event) {
                if (event.target === lightboxFrame) {
                    closeLightbox();
                }
            });

            var swipeStart = null;

            lightboxFrame.addEventListener('pointerdown', function (event) {
                if (event.pointerType === 'mouse' || event.target.closest('button')) {
                    return;
                }

                swipeStart = { x: event.clientX, y: event.clientY };
            }, { passive: true });

            lightboxFrame.addEventListener('pointerup', function (event) {
                if (!swipeStart) {
                    return;
                }

                var deltaX = event.clientX - swipeStart.x;
                var deltaY = event.clientY - swipeStart.y;

                swipeStart = null;

                if (Math.abs(deltaX) > 50 && Math.abs(deltaX) > Math.abs(deltaY)) {
                    moveLightbox(deltaX < 0 ? 1 : -1);
                }
            }, { passive: true });

            lightboxFrame.addEventListener('pointercancel', function () {
                swipeStart = null;
            });
        }

        lightbox.addEventListener('click', function (event) {
            if (event.target === lightbox) {
                closeLightbox();
            }
        });

        lightbox.addEventListener('close', syncBodyLock);

        lightbox.addEventListener('keydown', function (event) {
            if (event.key === 'ArrowRight') {
                event.preventDefault();
                moveLightbox(1);
            } else if (event.key === 'ArrowLeft') {
                event.preventDefault();
                moveLightbox(-1);
            } else if (event.key === 'Home') {
                event.preventDefault();
                lightboxIndex = 0;
                renderLightbox();
            } else if (event.key === 'End') {
                event.preventDefault();
                lightboxIndex = lightboxItems.length - 1;
                renderLightbox();
            }
        });
    }

    /* ---------- Свободные окна из Google Calendar ---------- */
    var scheduleSection = document.getElementById('schedule');
    var slotsRoot = document.querySelector('[data-slots]');
    var scheduleLink = document.querySelector('[data-schedule-link]');
    var slotsEndpoint = slotsRoot ? (slotsRoot.getAttribute('data-endpoint') || '').trim() : '';

    if (scheduleSection && slotsRoot && slotsEndpoint) {
        var slotsStatus = slotsRoot.querySelector('[data-slots-status]');
        var slotsDays = slotsRoot.querySelector('[data-slots-days]');
        var slotsRetry = slotsRoot.querySelector('[data-slots-retry]');
        var slotsTimeZone = 'Asia/Vladivostok';
        var slotsOffsetMinutes = 600;
        var slotsLoading = false;
        var slotsLoadedAt = 0;
        var whatsappBase = 'https://wa.me/79143300630';

        var setSlotsStatus = function (text, hidden) {
            if (!slotsStatus) {
                return;
            }

            slotsStatus.textContent = text;
            slotsStatus.hidden = Boolean(hidden);
        };

        var currentDateKey = function (date) {
            return new Intl.DateTimeFormat('en-CA', {
                timeZone: slotsTimeZone,
                year: 'numeric',
                month: '2-digit',
                day: '2-digit'
            }).format(date);
        };

        var getDayLabel = function (dateKey) {
            var parts = dateKey.split('-').map(Number);
            var localNoon = new Date(
                Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0) - slotsOffsetMinutes * 60000
            );
            var dateText = new Intl.DateTimeFormat('ru-RU', {
                timeZone: slotsTimeZone,
                day: 'numeric',
                month: 'long'
            }).format(localNoon);
            var today = currentDateKey(new Date());
            var tomorrow = currentDateKey(new Date(Date.now() + 86400000));

            if (dateKey === today) {
                return { title: 'Сегодня', date: dateText };
            }

            if (dateKey === tomorrow) {
                return { title: 'Завтра', date: dateText };
            }

            var weekday = new Intl.DateTimeFormat('ru-RU', {
                timeZone: slotsTimeZone,
                weekday: 'long'
            }).format(localNoon);

            return {
                title: weekday.charAt(0).toUpperCase() + weekday.slice(1),
                date: dateText
            };
        };

        var formatSlotTime = function (iso) {
            return new Intl.DateTimeFormat('ru-RU', {
                timeZone: slotsTimeZone,
                hour: '2-digit',
                minute: '2-digit'
            }).format(new Date(iso));
        };

        var slotWhatsappUrl = function (label, slot) {
            var message = 'Здравствуйте! Хочу записаться на наращивание ресниц: '
                + label.title + ', ' + label.date + ', '
                + formatSlotTime(slot.start) + '–' + formatSlotTime(slot.end) + '.';

            return whatsappBase + '?text=' + encodeURIComponent(message);
        };

        var renderSlots = function (data) {
            slotsDays.innerHTML = '';

            if (typeof data.offsetMinutes === 'number') {
                slotsOffsetMinutes = data.offsetMinutes;
            }

            var days = Array.isArray(data.days) ? data.days : [];

            if (!days.length) {
                var empty = document.createElement('div');
                empty.className = 'slots__empty';
                empty.innerHTML = 'Свободных окон пока нет. Напишите в '
                    + '<a href="' + whatsappBase + '" target="_blank" rel="noopener">WhatsApp</a>'
                    + ' — подберём удобное время.';
                slotsDays.appendChild(empty);
                return;
            }

            days.forEach(function (day) {
                if (!day || !Array.isArray(day.slots) || !day.slots.length) {
                    return;
                }

                var label = getDayLabel(day.date);
                var dayNode = document.createElement('section');
                dayNode.className = 'slots__day';

                var title = document.createElement('h3');
                title.className = 'slots__day-title';
                title.textContent = label.title;

                var date = document.createElement('span');
                date.textContent = label.date;
                title.appendChild(date);

                var list = document.createElement('div');
                list.className = 'slots__list';

                day.slots.forEach(function (slot) {
                    var link = document.createElement('a');
                    link.className = 'slot';
                    link.href = slotWhatsappUrl(label, slot);
                    link.target = '_blank';
                    link.rel = 'noopener';

                    var time = document.createElement('span');
                    time.className = 'slot__time';
                    time.textContent = formatSlotTime(slot.start) + '–' + formatSlotTime(slot.end);

                    var cta = document.createElement('span');
                    cta.className = 'slot__cta';
                    cta.textContent = 'Записаться →';

                    link.appendChild(time);
                    link.appendChild(cta);
                    list.appendChild(link);
                });

                dayNode.appendChild(title);
                dayNode.appendChild(list);
                slotsDays.appendChild(dayNode);
            });
        };

        var showSlotsError = function () {
            slotsDays.innerHTML = '';
            setSlotsStatus('Не удалось загрузить расписание. Проверьте интернет и попробуйте ещё раз.', false);

            if (slotsRetry) {
                slotsRetry.hidden = false;
            }
        };

        var loadSlots = function () {
            if (slotsLoading) {
                return;
            }

            slotsLoading = true;

            if (slotsRetry) {
                slotsRetry.hidden = true;
            }

            setSlotsStatus('Загружаем свободные окна…', false);

            fetch(slotsEndpoint, {
                headers: { Accept: 'application/json' },
                cache: 'no-store'
            })
                .then(function (response) {
                    if (!response.ok) {
                        throw new Error('HTTP ' + response.status);
                    }

                    return response.json();
                })
                .then(function (data) {
                    if (!data || !Array.isArray(data.days)) {
                        throw new Error('Invalid payload');
                    }

                    slotsLoadedAt = Date.now();
                    setSlotsStatus('', true);
                    renderSlots(data);
                })
                .catch(showSlotsError)
                .finally(function () {
                    slotsLoading = false;
                });
        };

        scheduleSection.hidden = false;

        if (scheduleLink) {
            scheduleLink.hidden = false;
        }

        if (slotsRetry) {
            slotsRetry.addEventListener('click', loadSlots);
        }

        window.setInterval(function () {
            if (!document.hidden) {
                loadSlots();
            }
        }, 300000);

        document.addEventListener('visibilitychange', function () {
            if (!document.hidden && Date.now() - slotsLoadedAt > 120000) {
                loadSlots();
            }
        });

        loadSlots();
    }

    /* ---------- Появление блоков при прокрутке ---------- */
    var revealTargets = document.querySelectorAll(
        '.section__head, .price-group, .faq__btn, .review-card, .cert-card, .contacts__info, .contacts__map, .cta__inner'
    );

    if (revealTargets.length) {
        if (reduceMotion.matches || !('IntersectionObserver' in window)) {
            Array.prototype.forEach.call(revealTargets, function (element) {
                element.classList.add('is-visible');
            });
        } else {
            var observer = new IntersectionObserver(function (entries, instance) {
                entries.forEach(function (entry) {
                    if (entry.isIntersecting) {
                        entry.target.classList.add('is-visible');
                        instance.unobserve(entry.target);
                    }
                });
            }, { rootMargin: '0px 0px -8% 0px', threshold: .08 });

            Array.prototype.forEach.call(revealTargets, function (element, index) {
                element.classList.add('reveal');
                element.style.setProperty('--reveal-delay', ((index % 4) * 70) + 'ms');
                observer.observe(element);
            });
        }
    }
}());
//-- Лобода С.А., 01.12.2026
