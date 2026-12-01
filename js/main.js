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
                if (paused || userPaused || document.hidden) {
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
