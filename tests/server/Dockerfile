# What a rented Ubuntu server already has. Everything else has to come from the guide.
FROM ubuntu:26.04
RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
        ca-certificates curl dbus git iproute2 nano openssh-server procps python3 sudo systemd systemd-sysv \
    && rm -rf /var/lib/apt/lists/* /usr/sbin/policy-rc.d \
    && echo 'ubuntu ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/ubuntu
STOPSIGNAL SIGRTMIN+3
CMD ["/sbin/init"]
